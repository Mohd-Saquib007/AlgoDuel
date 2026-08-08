const { io } = require("socket.io-client");

const socket = io("http://localhost:5000", {
  extraHeaders: { Cookie: "token=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6IjZhNzcyM2QzZDdjYTdhMWU3MWMwZDZiMCIsImlhdCI6MTc4NjE5MzAyMSwiZXhwIjoxNzg2Nzk3ODIxfQ.fRLLo1YsKHjSTA-mRzOkRu69MJhOTqnO6FrQ-MW4x2w" },
  reconnection: false,
});

const timeout = setTimeout(() => {
  console.log("TIMEOUT — no arena_sync received");
  process.exit(1);
}, 8000);

socket.on("connect", () => {
  console.log("connected:", socket.id);
  socket.emit("join_arena", { tournamentId: "6a7733b8986ac60f90d0630c" });
});

socket.on("arena_sync", (snapshot) => {
  console.log("arena_sync received:", JSON.stringify(snapshot));
  clearTimeout(timeout);
  socket.close();
  process.exit(0);
});

socket.on("arena_sync_error", (err) => {
  console.log("arena_sync_error:", JSON.stringify(err));
  clearTimeout(timeout);
  process.exit(1);
});

socket.on("connect_error", (err) => {
  console.log("connect_error:", err.message);
});
