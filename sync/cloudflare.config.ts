import { bindings, defineConfig } from "cf/config";

import * as entrypoint from "./src/index.js" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "memoir",
		compatibilityDate: "2026-12-01",
		entrypoint,
		env: {
			DB: bindings.d1({ name: "memoir" }),
			// Workers AI: speech to text, and summaries.
			AI: bindings.ai(),
			// The Google sign-in client's ID, shared with the chess opening trainer. It is public.
			GOOGLE_CLIENT_ID: bindings.text("174645412629-a0ultq32fe8qcrdcq4rod5h15f8oc5n2.apps.googleusercontent.com"),
		},
	},
});
