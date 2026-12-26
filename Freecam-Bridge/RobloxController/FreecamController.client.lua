--!strict
-- FreecamController.client.lua
-- Drop into StarterPlayer -> StarterPlayerScripts in a compatible Roblox Studio experience.
-- Independent client-side freecam controller:
--   * Saves and restores original CameraType, CFrame, FieldOfView, Focus, CameraSubject, MouseBehavior, MouseIconEnabled
--   * Smooth exponential movement and rotation
--   * Handles character respawn and CurrentCamera replacement
--   * Single-instance guard (destroys previous controller cleanly on reload)
--   * Optional Studio plugin bridge via ReplicatedStorage.FreecamBridgeEvents
--   * Never kills, teleports, or permanently modifies the player's character

local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local RunService = game:GetService("RunService")
local UserInputService = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local LOCAL_PLAYER = Players.LocalPlayer
local RENDER_STEP_NAME = "FreecamBridge.ControllerStep"
local INSTANCE_ATTRIBUTE = "FreecamBridgeControllerId"
local CONTROLLER_VERSION = "1.0.0"

-- Default user-configurable bindings & movement
local Config = {
	ToggleKey = Enum.KeyCode.P,
	ExitKey = Enum.KeyCode.Escape,
	ForwardKey = Enum.KeyCode.W,
	BackwardKey = Enum.KeyCode.S,
	LeftKey = Enum.KeyCode.A,
	RightKey = Enum.KeyCode.D,
	UpKey = Enum.KeyCode.Space,
	DownKey = Enum.KeyCode.LeftControl,
	BoostKey = Enum.KeyCode.LeftShift,
	BaseSpeed = 32,          -- studs / second
	BoostMultiplier = 2.75,  -- multiplier when Shift is held
	MoveSmoothing = 10,      -- higher = snappier velocity damping
	LookSensitivity = 0.25,  -- degrees per pixel
	PitchLimitDeg = 89,
}

-- Single-instance guard: supersede any older instance safely
local instanceId = tostring(os.clock()) .. "-" .. tostring(math.random(1000, 9999))
LOCAL_PLAYER:SetAttribute(INSTANCE_ATTRIBUTE, instanceId)

local function isCurrentInstance(): boolean
	return LOCAL_PLAYER:GetAttribute(INSTANCE_ATTRIBUTE) == instanceId
end

type CameraSnapshot = {
	CameraType: Enum.CameraType,
	CFrame: CFrame,
	Focus: CFrame,
	FieldOfView: number,
	CameraSubject: Instance?,
	MouseBehavior: Enum.MouseBehavior,
	MouseIconEnabled: boolean,
}

local state = {
	enabled = false,
	yaw = 0,
	pitch = 0,
	position = Vector3.zero,
	velocity = Vector3.zero,
	savedCamera = nil :: CameraSnapshot?,
	rightMouseHeld = false,
	connections = {} :: { RBXScriptConnection },
	boundCamera = nil :: Camera?,
}

-- Optional event channel exposed by FreecamBridgePlugin inside Studio play sessions
local bridgeFolder = ReplicatedStorage:FindFirstChild("FreecamBridgeEvents")
local commandEvent: BindableEvent? = nil
local statusEvent: BindableEvent? = nil
if bridgeFolder and bridgeFolder:IsA("Folder") then
	local cmd = bridgeFolder:FindFirstChild("Command")
	local status = bridgeFolder:FindFirstChild("Status")
	if cmd and cmd:IsA("BindableEvent") then
		commandEvent = cmd
	end
	if status and status:IsA("BindableEvent") then
		statusEvent = status
	end
end

local function notifyBridgeStatus(enabled: boolean, ok: boolean, requestId: string?, errorMsg: string?)
	if statusEvent then
		statusEvent:Fire({
			type = "controller_ack",
			requestId = requestId,
			enabled = enabled,
			ok = ok,
			error = errorMsg,
			controllerVersion = CONTROLLER_VERSION,
		})
	end
end

local function getCamera(): Camera?
	return Workspace.CurrentCamera
end

local function saveCameraSnapshot(cam: Camera): CameraSnapshot
	return {
		CameraType = cam.CameraType,
		CFrame = cam.CFrame,
		Focus = cam.Focus,
		FieldOfView = cam.FieldOfView,
		CameraSubject = cam.CameraSubject,
		MouseBehavior = UserInputService.MouseBehavior,
		MouseIconEnabled = UserInputService.MouseIconEnabled,
	}
end

local function restoreCameraSnapshot(cam: Camera?, snapshot: CameraSnapshot?)
	if snapshot then
		UserInputService.MouseBehavior = snapshot.MouseBehavior
		UserInputService.MouseIconEnabled = snapshot.MouseIconEnabled
	else
		UserInputService.MouseBehavior = Enum.MouseBehavior.Default
		UserInputService.MouseIconEnabled = true
	end

	if not cam then
		return
	end

	if snapshot then
		cam.CameraType = snapshot.CameraType
		cam.FieldOfView = snapshot.FieldOfView
		cam.CFrame = snapshot.CFrame
		cam.Focus = snapshot.Focus
		if snapshot.CameraSubject and snapshot.CameraSubject.Parent ~= nil then
			cam.CameraSubject = snapshot.CameraSubject
		end
	else
		cam.CameraType = Enum.CameraType.Custom
		local character = LOCAL_PLAYER.Character
		if character then
			local humanoid = character:FindFirstChildOfClass("Humanoid")
			if humanoid then
				cam.CameraSubject = humanoid
			end
		end
	end
end

local function computeMovementInput(): Vector3
	local move = Vector3.zero
	if UserInputService:IsKeyDown(Config.ForwardKey) then
		move += Vector3.new(0, 0, -1)
	end
	if UserInputService:IsKeyDown(Config.BackwardKey) then
		move += Vector3.new(0, 0, 1)
	end
	if UserInputService:IsKeyDown(Config.LeftKey) then
		move += Vector3.new(-1, 0, 0)
	end
	if UserInputService:IsKeyDown(Config.RightKey) then
		move += Vector3.new(1, 0, 0)
	end
	if UserInputService:IsKeyDown(Config.UpKey) then
		move += Vector3.new(0, 1, 0)
	end
	if UserInputService:IsKeyDown(Config.DownKey) then
		move += Vector3.new(0, -1, 0)
	end
	if move.Magnitude > 1 then
		move = move.Unit
	end
	return move
end

local function onRenderStep(dt: number)
	if not isCurrentInstance() or not state.enabled then
		return
	end

	local cam = getCamera()
	if not cam then
		return
	end

	-- Re-assert Scriptable if Roblox scripts tried to flip CameraType back
	if cam.CameraType ~= Enum.CameraType.Scriptable then
		cam.CameraType = Enum.CameraType.Scriptable
	end

	if state.rightMouseHeld then
		local delta = UserInputService:GetMouseDelta()
		state.yaw -= math.rad(delta.X * Config.LookSensitivity)
		state.pitch = math.clamp(
			state.pitch - math.rad(delta.Y * Config.LookSensitivity),
			-math.rad(Config.PitchLimitDeg),
			math.rad(Config.PitchLimitDeg)
		)
	end

	local rotation = CFrame.fromEulerAnglesYXZ(state.pitch, state.yaw, 0)
	local localInput = computeMovementInput()
	local speed = Config.BaseSpeed
	if UserInputService:IsKeyDown(Config.BoostKey) then
		speed *= Config.BoostMultiplier
	end

	local desiredVelocity = (rotation:VectorToWorldSpace(localInput)) * speed
	local alpha = 1 - math.exp(-Config.MoveSmoothing * math.min(dt, 0.1))
	state.velocity = state.velocity:Lerp(desiredVelocity, alpha)
	state.position += state.velocity * dt

	local targetCFrame = CFrame.new(state.position) * rotation
	cam.CFrame = targetCFrame
	cam.Focus = targetCFrame
end

local function setFreecamEnabled(nextEnabled: boolean, requestId: string?): boolean
	local cam = getCamera()
	if not cam then
		notifyBridgeStatus(false, false, requestId, "Workspace.CurrentCamera is nil.")
		return false
	end

	if nextEnabled == state.enabled then
		notifyBridgeStatus(state.enabled, true, requestId, nil)
		return true
	end

	if nextEnabled then
		state.savedCamera = saveCameraSnapshot(cam)
		local pitch, yaw = cam.CFrame:ToEulerAnglesYXZ()
		state.pitch = math.clamp(pitch, -math.rad(Config.PitchLimitDeg), math.rad(Config.PitchLimitDeg))
		state.yaw = yaw
		state.position = cam.CFrame.Position
		state.velocity = Vector3.zero
		state.rightMouseHeld = false
		state.boundCamera = cam
		state.enabled = true

		cam.CameraType = Enum.CameraType.Scriptable
		RunService:BindToRenderStep(RENDER_STEP_NAME, Enum.RenderPriority.Camera.Value + 1, onRenderStep)
	else
		state.enabled = false
		state.rightMouseHeld = false
		state.velocity = Vector3.zero
		pcall(function()
			RunService:UnbindFromRenderStep(RENDER_STEP_NAME)
		end)
		restoreCameraSnapshot(cam, state.savedCamera)
		state.savedCamera = nil
		state.boundCamera = nil
	end

	notifyBridgeStatus(state.enabled, true, requestId, nil)
	return true
end

local function cleanup()
	if state.enabled then
		setFreecamEnabled(false, nil)
	end
	for _, conn in ipairs(state.connections) do
		conn:Disconnect()
	end
	table.clear(state.connections)
end

-- Input handling (ignores typing inside TextBoxes)
table.insert(state.connections, UserInputService.InputBegan:Connect(function(input: InputObject, gameProcessed: boolean)
	if not isCurrentInstance() then
		cleanup()
		return
	end

	if input.UserInputType == Enum.UserInputType.MouseButton2 and state.enabled then
		state.rightMouseHeld = true
		UserInputService.MouseBehavior = Enum.MouseBehavior.LockCurrentPosition
		UserInputService.MouseIconEnabled = false
		return
	end

	if gameProcessed or UserInputService:GetFocusedTextBox() ~= nil then
		return
	end

	if input.KeyCode == Config.ToggleKey then
		setFreecamEnabled(not state.enabled, nil)
	elseif input.KeyCode == Config.ExitKey and state.enabled then
		setFreecamEnabled(false, nil)
	end
end))

table.insert(state.connections, UserInputService.InputEnded:Connect(function(input: InputObject)
	if input.UserInputType == Enum.UserInputType.MouseButton2 and state.rightMouseHeld then
		state.rightMouseHeld = false
		if state.enabled then
			UserInputService.MouseBehavior = Enum.MouseBehavior.Default
			UserInputService.MouseIconEnabled = true
		end
	end
end))

-- Handle camera replacement safely
table.insert(state.connections, Workspace:GetPropertyChangedSignal("CurrentCamera"):Connect(function()
	if not isCurrentInstance() then
		cleanup()
		return
	end

	local nextCam = Workspace.CurrentCamera
	if state.enabled and nextCam and nextCam ~= state.boundCamera then
		state.boundCamera = nextCam
		nextCam.CameraType = Enum.CameraType.Scriptable
	end
end))

-- Handle character respawning without teleporting or modifying character properties
table.insert(state.connections, LOCAL_PLAYER.CharacterAdded:Connect(function(character: Model)
	if not isCurrentInstance() then
		cleanup()
		return
	end

	if not state.enabled then
		return
	end

	-- Keep savedCamera subject pointed at the new Humanoid so exit restores cleanly
	local humanoid = character:WaitForChild("Humanoid", 5)
	if humanoid and humanoid:IsA("Humanoid") and state.savedCamera then
		state.savedCamera.CameraSubject = humanoid
	end
end))

-- Handle commands forwarded by the Studio plugin bridge
if commandEvent then
	table.insert(state.connections, commandEvent.Event:Connect(function(payload: any)
		if not isCurrentInstance() or typeof(payload) ~= "table" then
			return
		end

		if payload.type == "set_freecam" and typeof(payload.enabled) == "boolean" then
			setFreecamEnabled(payload.enabled, payload.requestId)
		elseif payload.type == "configure" then
			if typeof(payload.speed) == "number" then
				Config.BaseSpeed = math.clamp(payload.speed, 4, 200)
			end
			if typeof(payload.sensitivity) == "number" then
				Config.LookSensitivity = math.clamp(payload.sensitivity, 0.05, 1.5)
			end
			if typeof(payload.hotkey) == "string" then
				local mapped = Enum.KeyCode:FromName(payload.hotkey)
				if mapped then
					Config.ToggleKey = mapped
				end
			end
			notifyBridgeStatus(state.enabled, true, payload.requestId, nil)
		end
	end))
end

-- Ensure clean teardown if script is removed or superseded
table.insert(state.connections, script.Destroying:Connect(cleanup))
table.insert(state.connections, LOCAL_PLAYER:GetAttributeChangedSignal(INSTANCE_ATTRIBUTE):Connect(function()
	if not isCurrentInstance() then
		cleanup()
	end
end))
