import React from "react";
import ReactDOM from "react-dom/client";
import App from "./App.jsx";

console.log("Main.jsx is executing"); // Debug log

ReactDOM.createRoot(document.querySelector("#root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
