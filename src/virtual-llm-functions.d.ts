declare module "virtual:hec-llm-functions" {
  export interface ScannedLlmFunction {
    functionName: string;
    taskKeys: string[];
    detectedProviders: string[];
    detectedModels: string[];
    capabilities: string[];
    routed: boolean;
    gateLimit: number | null;
    gateWindowSec: number | null;
  }
  export const scannedLlmFunctions: ScannedLlmFunction[];
}
