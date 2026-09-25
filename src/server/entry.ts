import app from "./index";
import { canvasMediaRoutes } from "./canvas-media-routes";
import { generationRoutes } from "./generation-routes";
import { agentControlRoutes } from "./agent-control-routes";

app.route("/api", canvasMediaRoutes);
app.route("/api", generationRoutes);
app.route("/api", agentControlRoutes);

export default app;
