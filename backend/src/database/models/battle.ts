import mongoose from "mongoose";
import type { Types as MongooseTypes } from "mongoose";

const { Schema, Types } = mongoose;

type BattleVoteRecord = {
  userId: MongooseTypes.ObjectId;
  movieAId: MongooseTypes.ObjectId;
  movieBId: MongooseTypes.ObjectId;
  winnerMovieId: MongooseTypes.ObjectId;
  battleKey: string;
};

const battleVoteSchema = new Schema<BattleVoteRecord>({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  movieAId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  movieBId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  winnerMovieId: { type: Schema.Types.ObjectId, ref: "Movie", required: true },
  battleKey: { type: String, required: true },
}, { timestamps: true, collection: "battle_votes" });

battleVoteSchema.pre("validate", function () {
  if (this.movieAId.equals(this.movieBId)) {
    this.invalidate("movieBId", "A movie cannot battle itself.");
    return;
  }
  this.battleKey = [this.movieAId.toString(), this.movieBId.toString()].sort().join(":");
  if (!this.movieAId.equals(this.winnerMovieId) && !this.movieBId.equals(this.winnerMovieId)) {
    this.invalidate("winnerMovieId", "The winning movie must be one of the compared movies.");
  }
});

battleVoteSchema.index({ userId: 1, battleKey: 1 }, { unique: true });
battleVoteSchema.index({ battleKey: 1, winnerMovieId: 1 });

export const BattleVote = mongoose.models.BattleVote
  ?? mongoose.model("BattleVote", battleVoteSchema, "battle_votes");
