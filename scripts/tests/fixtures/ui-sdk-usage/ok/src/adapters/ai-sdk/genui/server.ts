import { validatePayload } from "@a2ui/agent";
import { z } from "zod";

export const check = [validatePayload, z];
