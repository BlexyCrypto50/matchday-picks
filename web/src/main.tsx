import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App";
import { Admin } from "./Admin";
import "./styles.css";
import { startMotion } from "./motion";

const isAdmin = () => location.hash.startsWith("#/admin");

function Root() {
  const [admin, setAdmin] = useState(isAdmin);
  useEffect(() => {
    const on = () => {
      setAdmin(isAdmin());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return admin ? <Admin /> : <App />;
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);

startMotion();
