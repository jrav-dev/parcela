"use client";

import { anonymousClient } from "better-auth/client/plugins";
import { createAuthClient } from "better-auth/react";

export const authCliente = createAuthClient({ plugins: [anonymousClient()] });
