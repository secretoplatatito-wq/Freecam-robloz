--!strict
-- FreecamBridgePlugin.server.lua
-- Official Roblox Studio Plugin that connects to FreecamBridge.exe over localhost WebSocket
-- using HttpService:CreateWebStreamClient(Enum.WebStreamClientType.WebSocket, ...).
--
-- IMPORTANT: HttpService:CreateWebStreamClient is a Roblox Studio API.
-- It does NOT run inside published live experiences or arbitrary third-party games.

local HttpService = game:GetService("HttpService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local BRIDGE_URL = "ws://127.0.0.1:28475/freecam"
local PROTOCOL_VERSION = "1.0"
local PLUGIN_VERSION = "1.0.0"

local toolbar = plugin:CreateToolbar("Freecam Bridge")
local connectButton = toolbar:CreateButton(
	"ConnectBridge",
	"Connect or disconnect from Freecam Bridge on 127.0.0.1:28475",
	""
)
connectButton.ClickableWhenViewportHidden = true

local wsClient: WebStreamClient? = nil
local isConnected = false
local connections: { RBXScriptConnection } = {}

local function getOrCreateBridgeEvents(): (BindableEvent, BindableEvent)
	local folder = ReplicatedStorage:FindFirstChild("FreecamBridgeEvents")
	if not folder then
		folder = Instance.new("Folder")
		folder.Name = "FreecamBridgeEvents"
		folder.Parent = ReplicatedStorage
	end

	local commandEvent = folder:FindFirstChild("Command")
	if not commandEvent then
		commandEvent = Instance.new("BindableEvent")
		commandEvent.Name = "Command"
		commandEvent.Parent = folder
	end

	local statusEvent = folder:FindFirstChild("Status")
	if not statusEvent then
		statusEvent = Instance.new("BindableEvent")
		statusEvent.Name = "Status"
		statusEvent.Parent = folder
	end

	return commandEvent :: BindableEvent, statusEvent :: BindableEvent
end

local commandEvent, statusEvent = getOrCreateBridgeEvents()

local function sendJson(payload: { [string]: any })
	if not wsClient or not isConnected then
		return
	end
	payload.protocol = PROTOCOL_VERSION
	payload.timestampUtc = DateTime.now():ToIsoDate()
	local ok, encoded = pcall(function()
		return HttpService:JSONEncode(payload)
	end)
	if ok and encoded then
		pcall(function()
			wsClient:Send(encoded)
		end)
	end
end

statusEvent.Event:Connect(function(payload: any)
	if typeof(payload) == "table" and isConnected then
		sendJson(payload)
	end
end)

local function disconnectBridge()
	isConnected = false
	for _, conn in ipairs(connections) do
		conn:Disconnect()
	end
	table.clear(connections)

	if wsClient then
		pcall(function()
			wsClient:Close()
		end)
		wsClient = nil
	end
	connectButton:SetActive(false)
end

local function connectBridge()
	disconnectBridge()

	local ok, clientOrErr = pcall(function()
		return HttpService:CreateWebStreamClient(Enum.WebStreamClientType.WebSocket, {
			Url = BRIDGE_URL,
		})
	end)

	if not ok or not clientOrErr then
		warn("[Freecam Bridge] Failed to open WebSocket stream:", clientOrErr)
		return
	end

	wsClient = clientOrErr :: WebStreamClient

	table.insert(connections, wsClient.Opened:Connect(function()
		isConnected = true
		connectButton:SetActive(true)
		sendJson({
			type = "controller_hello",
			environment = "RobloxStudio",
			placeName = game.Name ~= "" and game.Name or "Studio Place",
			controllerVersion = PLUGIN_VERSION,
		})
	end))

	table.insert(connections, wsClient.MessageReceived:Connect(function(raw: string)
		local decodedOk, message = pcall(function()
			return HttpService:JSONDecode(raw)
		end)
		if not decodedOk or typeof(message) ~= "table" then
			return
		end

		if message.type == "set_freecam" or message.type == "configure" then
			commandEvent:Fire(message)
		elseif message.type == "ping" then
			sendJson({
				type = "pong",
				requestId = message.requestId,
			})
		end
	end))

	table.insert(connections, wsClient.Error:Connect(function(statusCode: number, errMessage: string)
		warn(string.format("[Freecam Bridge] WebSocket error (%s): %s", tostring(statusCode), tostring(errMessage)))
	end))

	table.insert(connections, wsClient.Closed:Connect(function()
		disconnectBridge()
	end))
end

connectButton.Click:Connect(function()
	if isConnected or wsClient then
		disconnectBridge()
	else
		connectBridge()
	end
end)

plugin.Unloading:Connect(disconnectBridge)
