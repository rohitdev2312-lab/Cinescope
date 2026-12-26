import {
  Follow,
  User,
} from "./accounts.ts";
import { Movie } from "./catalog.ts";
import {
  Comment,
  Expectation,
  Rating,
  ReleaseReminder,
  Review,
  ReviewHelpful,
  ReviewLike,
} from "./engagement.ts";
import { CustomCollection, Favourite, Watchlist } from "./library.ts";
import { CommunityPost, CommunityPostLike, Notification, Poll, PollVote, Report } from "./community.ts";
import { ChatMessage, ChatSession } from "./chat.ts";
import { BattleVote } from "./battle.ts";

export {
  User, Follow, Movie, Review, ReviewLike, ReviewHelpful, Rating, Expectation, ReleaseReminder, Watchlist, Favourite, Comment,
};
export { CustomCollection, CommunityPost, CommunityPostLike, Poll, PollVote, Report, Notification };
export { ChatSession, ChatMessage, BattleVote };

export const allModels = [
  User,
  Movie,
  Review,
  ReviewLike,
  ReviewHelpful,
  Rating,
  Expectation,
  ReleaseReminder,
  Watchlist,
  Favourite,
  Comment,
  CommunityPost,
  CommunityPostLike,
  Poll,
  PollVote,
  Notification,
  ChatSession,
  ChatMessage,
  Report,
  BattleVote,
  Follow,
  CustomCollection,
];
