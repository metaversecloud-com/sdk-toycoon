import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import GlobalProvider from "./context/GlobalProvider";
import App from "./App";
import "./index.css";

// The app's entry point: global state around the router, around App (which reads the iframe's query params)
ReactDOM.createRoot(document.getElementById("root")!).render(
  <GlobalProvider>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </GlobalProvider>,
);
