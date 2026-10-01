import { Hono } from "hono";
import { duplicateProject } from "./project-duplicate";

type Bindings = { DB: D1Database; MEDIA: R2Bucket };

export const projectDuplicateRoutes = new Hono<{ Bindings: Bindings }>();

projectDuplicateRoutes.post("/projects/:id/duplicate", async (c) => {
  try {
    const project = await duplicateProject(c.env, c.req.param("id"));
    if (!project) return c.json({ error: "project_not_found" }, 404);
    return c.json({ project }, 201);
  } catch (error) {
    console.error("project_duplicate_failed", error);
    return c.json({ error: "project_duplicate_failed" }, 500);
  }
});
