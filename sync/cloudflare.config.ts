import { bindings, defineConfig } from "cf/config";

import * as entrypoint from "./src/index.js" with { type: "cf-worker" };

export default defineConfig({
	worker: {
		name: "memoir",
		compatibilityDate: "2026-12-01",
		entrypoint,
		env: {
			DB: bindings.d1({ id: "23103e0f-d79e-4f86-a462-45430f4b7622", name: "memoir" }),
			// Workers AI: speech to text, and summaries.
			AI: bindings.ai(),
			// The Google sign-in client's ID. It is public: every page that shows a Google button carries it.
			GOOGLE_CLIENT_ID: bindings.text("508692825189-agj1p786slssl0lpu2e2no40kfmji92f.apps.googleusercontent.com"),
		},
	},
});
