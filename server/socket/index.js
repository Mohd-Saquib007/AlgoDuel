const { Server } = require("socket.io");

const battleSocket = require("./battleSocket");
const socketAuthMiddleware = require("../middleware/socketAuth.middleware");

function initializeSocket(server) {

    const io = new Server(server, {
        cors: {
            origin: "http://localhost:5173",
            credentials: true,
        },
    });

    io.use(socketAuthMiddleware);

    io.on("connection", (socket) => {

        console.log(
            `✅ ${socket.user.username} connected (${socket.id})`
        );

        battleSocket(io, socket);

        socket.on("disconnect", () => {

            console.log(
                `❌ ${socket.user.username} disconnected`
            );

        });

    });

    return io;
}

module.exports = initializeSocket;