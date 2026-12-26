import { createApp } from "./app.ts";
import { connectDatabase } from "./database/connection.ts";
import { MongoMovieRepository } from "./database/movieRepository.ts";

const portValue = Number(process.env.PORT ?? "4000");
if (!Number.isInteger(portValue) || portValue < 1 || portValue > 65535) {
  throw new Error("PORT must be an integer between 1 and 65535.");
}

const databaseUri = process.env.MONGODB_URI;
if (databaseUri) await connectDatabase(databaseUri);
else console.warn("MONGODB_URI is not configured; movie metadata will not be persisted.");

const app = createApp({
  movieRepository: databaseUri ? new MongoMovieRepository() : undefined,
});
app.listen(portValue, () => {
  console.log(`CineScope movie API listening on http://localhost:${portValue}`);
});
