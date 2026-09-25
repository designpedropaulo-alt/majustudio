import app from "./index";
import { generationRoutes } from "./generation-routes";

app.route("/api", generationRoutes);

export default app;
