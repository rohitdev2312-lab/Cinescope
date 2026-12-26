import mongoose from "mongoose";
import { connectDatabase } from "./connection.ts";
import { allModels } from "./models/index.ts";

await connectDatabase();
for (const model of allModels) {
  await model.createIndexes();
}
console.info(`Ensured indexes for ${allModels.length} CineScope collections.`);
await mongoose.disconnect();
