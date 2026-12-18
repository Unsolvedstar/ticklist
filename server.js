// Runs the app as an ordinary server: on your own computer, or on any host that runs Node.
import { createApp } from "./src/app.js";
import { config } from "./src/config.js";
import { connect } from "./src/db.js";

const db = await connect({ url: config.databaseUrl, directory: "./data/pglite" });
const server = createApp(db, config).listen(config.port, (error) => {
  if (error) throw error;
  console.log(`Ticklist is running at http://localhost:${config.port}`);
  if (!config.databaseUrl) console.log("Data is kept in ./data/pglite. Set DATABASE_URL to use a PostgreSQL server.");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => {
    server.close(async () => {
      await db.close();
      process.exit(0);
    });
    server.closeAllConnections();
  });
}
