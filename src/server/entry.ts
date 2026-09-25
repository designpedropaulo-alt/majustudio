import app from "./index";
import { stage6Routes } from "./stage6";

app.route("/api", stage6Routes);

export default app;
