// Runs the app on Vercel. vercel.json sends every request that isn't for a file in public/ here.
import { createApp } from "../src/app.js";
import { config } from "../src/config.js";
import { connect } from "../src/db.js";

const db = await connect({ url: config.databaseUrl });

export default createApp(db, config);
