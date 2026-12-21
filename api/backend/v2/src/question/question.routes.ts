import { Db } from "mongodb";
import { Router } from "express";
import { authenticateToken, requireEditor } from "../middleware/authenticateToken";
import { asyncHandler } from "../shared/http";
import { QuestionController } from "./question.controller";
import { QuestionRepository } from "./question.repository";

export function createQuestionRouter(db: Db): Router {
  const controller = new QuestionController(new QuestionRepository(db));
  const router = Router();

  router.get("/questions", authenticateToken, asyncHandler(controller.list));
  router.get("/questions/:id", authenticateToken, asyncHandler(controller.getById));
  router.post("/questions", authenticateToken, requireEditor, asyncHandler(controller.create));
  router.put("/questions/:id", authenticateToken, requireEditor, asyncHandler(controller.update));
  router.delete("/questions/:id", authenticateToken, requireEditor, asyncHandler(controller.remove));

  return router;
}
