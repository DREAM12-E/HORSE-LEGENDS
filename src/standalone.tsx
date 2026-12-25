/** Point d'entrée du fichier HTML autonome (100 % local, sauvegarde localStorage). */
import { createRoot } from "react-dom/client";
import { GameRoot } from "@/components/game-root";

createRoot(document.getElementById("app")!).render(<GameRoot />);
