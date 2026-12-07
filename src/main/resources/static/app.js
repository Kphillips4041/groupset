const stompClient = new StompJs.Client({
    brokerURL: 'ws://localhost:8080/game-websocket'
});

let pendingCreateGame = false;
let pendingJoinGame = null;
let currentGameTopic = null;
let gameSubscription = null;
let isGameCreator = false;
let currentGameId = null;

stompClient.onConnect = (frame) => {
    setConnected(true);
    console.log('Connected: ' + frame);
    stompClient.subscribe('/user/queue/game-created', (response) => {
        const game = JSON.parse(response.body);
        isGameCreator = true;
        currentGameId = game.gameId;
        showGameStatus("Joined game " + game.gameId, true);
        showGame(game);
    });
    stompClient.subscribe('/user/queue/join-game-result', (response) => {
        const result = JSON.parse(response.body);
        if (result.success) {
            isGameCreator = false;
            currentGameId = result.gameId;
            clearJoinError();
            showGameStatus("Joined game " + result.gameId, true);
            showGame(result);
            $("#join-game-modal").modal("hide");
        }
        else {
            showJoinError(result.message);
            showGameStatus(result.message, false);
        }
    });
    if (pendingCreateGame) {
        pendingCreateGame = false;
        sendCreateGame();
    }
    if (pendingJoinGame) {
        const request = pendingJoinGame;
        pendingJoinGame = null;
        sendJoinGame(request);
    }
};

stompClient.onWebSocketError = (error) => {
    console.error('Error with websocket', error);
};

stompClient.onStompError = (frame) => {
    console.error('Broker reported error: ' + frame.headers['message']);
    console.error('Additional details: ' + frame.body);
};

stompClient.onDisconnect = () => {
    setConnected(false);
    resetGame();
    console.log('Disconnected');
};

function setConnected(connected) {
    const status = $("#websocket-status");
    status.text(connected ? "Connected" : "Disconnected");
    status.toggleClass("label-success", connected);
    status.toggleClass("label-default", !connected);
}

function showGameStatus(message, success) {
    const status = $("#game-status");
    status.text(message);
    status.toggleClass("label-success", success);
    status.toggleClass("label-danger", !success);
    status.show();
}

function showJoinError(message) {
    $("#join-game-error").text(message).show();
}

function clearJoinError() {
    $("#join-game-error").hide().text("");
}

function showGame(game) {
    $("#welcome-panel").hide();
    $("#game-id").text(game.gameId);
    $("#lobby-panel").show();
    updatePlayerList(game.players);
    $("#start-game").prop("disabled", false).toggle(isGameCreator);
    subscribeToGame(game.topic);
}

function subscribeToGame(topic) {
    if (!topic || currentGameTopic === topic) {
        return;
    }
    if (gameSubscription) {
        gameSubscription.unsubscribe();
        gameSubscription = null;
    }
    currentGameTopic = topic;
    gameSubscription = stompClient.subscribe(topic, (message) => {
        if (currentGameTopic !== topic) {
            return;
        }
        updateGameState(JSON.parse(message.body));
    });
}

function updateGameState(state) {
    $("#game-id").text(state.gameId);
    $("#lobby-panel").show();
    updatePlayerList(state.players);
}

function updatePlayerList(players) {
    const list = $("#player-list");
    list.empty();
    (players || []).forEach((player) => {
        list.append($("<li>").text(player));
    });
}

function resetGame() {
    currentGameTopic = null;
    gameSubscription = null;
    isGameCreator = false;
    currentGameId = null;
    $("#game-status").hide().text("");
    $("#welcome-panel").show();
    $("#lobby-panel").hide();
    $("#game-id").text("");
    $("#player-list").empty();
    $("#start-game").prop("disabled", false).hide();
}

function connect() {
    stompClient.activate();
}

function sendCreateGame() {
    stompClient.publish({
        destination: "/app/create-game",
        body: JSON.stringify({'name': $("#name").val()})
    });
}

function createGame() {
    if (stompClient.connected) {
        sendCreateGame();
        return;
    }
    pendingCreateGame = true;
    connect();
}

function sendJoinGame(request) {
    stompClient.publish({
        destination: "/app/join-game",
        body: JSON.stringify(request)
    });
}

function startGame() {
    if (!currentGameId || !stompClient.connected) {
        return;
    }
    stompClient.publish({
        destination: "/app/start-game",
        body: JSON.stringify({'gameId': currentGameId})
    });
    $("#start-game").prop("disabled", true).hide();
}

function joinGame() {
    clearJoinError();
    const request = {
        gameId: $("#game-code").val().trim(),
        name: $("#name").val().trim()
    };
    if (!request.gameId) {
        showJoinError("Enter a game ID.");
        return;
    }
    if (stompClient.connected) {
        sendJoinGame(request);
        return;
    }
    pendingJoinGame = request;
    connect();
}

$(function () {
    $("form").on('submit', (e) => e.preventDefault());
    setConnected(false);
    $( "#join-game" ).click(() => {
        clearJoinError();
        $("#join-game-modal").modal("show");
    });
    $( "#join-game-submit" ).click(() => joinGame());
    $( "#create-game" ).click(() => createGame());
    $( "#start-game" ).click(() => startGame());
});
