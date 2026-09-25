import app from "./index";
import { canvasMediaRoutes } from "./canvas-media-routes";
import { generationRoutes } from "./generation-routes";

app.route("/api", canvasMediaRoutes);
app.route("/api", generationRoutes);

export default app;
