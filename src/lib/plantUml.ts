import {
  cachedPlantUmlRenderer,
  createPlantUmlServerRenderer,
  type PlantUmlRenderer,
} from "@/shared/ui/patterns/exam/plantUmlRender";

const serverUrl = (import.meta.env.VITE_PLANTUML_URL as string | undefined)?.trim();

/**
 * Draws PlantUML essay diagrams through the PlantUML server in
 * VITE_PLANTUML_URL. Undefined when none is configured: the workspace then
 * takes the code as the answer and says no preview is available.
 */
export const plantUmlRenderer: PlantUmlRenderer | undefined = serverUrl
  ? cachedPlantUmlRenderer(createPlantUmlServerRenderer(serverUrl))
  : undefined;
