import { serve } from "../_shared/http.ts";
import { handle } from "./handler.ts";
serve(handle);
