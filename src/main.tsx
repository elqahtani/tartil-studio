import { createRoot } from "react-dom/client";
import "./fonts.ts";
import "./app.css";
import { App } from "./App.tsx";
createRoot(document.getElementById("root")!).render(<App />);
