const { io } = require("socket.io-client");

const socket = io("http://localhost:5000", {
  extraHeaders: { Cookie: "token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZhNzcyM2QzZDdjYTdhMWU3MWMwZDZiMCIsImlhdCI6MTc4NjE5MzAyMSwiZXhwIjoxNzg2Nzk3ODIxfQ.fRLLo1YsKHjSTA-mRzOkRu69MJhOTqnO6FrQ-MW4x2w" },
  reconnection: false,
});

const timeout = setTimeout(() => {
  console.log("TIMEOUT — no leaderboard_updated received within window");
  process.exit(1);
}, 20000);

socket.on("connect", () => {
  console.log("connected, joining arena and waiting for leaderboard_updated...");
  socket.emit("join_arena", { tournamentId: "6a7733b8986ac60f90d0630c" });
});

socket.on("arena_sync", (s) => console.log("arena_sync:", JSON.stringify(s)));

socket.on("leaderboard_updated", (snapshot) => {
  console.log("leaderboard_updated received:", JSON.stringify(snapshot));
  clearTimeout(timeout);
  socket.close();
  process.exit(0);
});
