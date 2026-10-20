import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";

// Sin `globals`, Testing Library no desmonta solo entre tests.
afterEach(() => {
  cleanup();
});
