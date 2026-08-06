const queueManager = require("./queueManager");

module.exports = (io, socket) => {

    console.log(
        `⚔️ Battle Socket Ready : ${socket.user.username}`
    );

    socket.on("battle:queue:join", async () => {

        await queueManager.joinQueue(io, socket);

    });

    socket.on("battle:queue:leave", () => {

        queueManager.leaveQueue(socket);

    });

    socket.on("disconnect", () => {

        queueManager.leaveQueue(socket);

    });

};