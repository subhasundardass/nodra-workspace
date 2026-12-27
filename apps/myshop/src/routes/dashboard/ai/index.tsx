import { createFileRoute } from "@tanstack/react-router";
import AIAssistantPage from "@/components/ai/assistant-page";

export const Route = createFileRoute("/dashboard/ai/")({
  component: AIAssistantPage,
});
