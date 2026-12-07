#!/usr/bin/env bun
//MISE description="Check that the bindings match a fresh run of abi:generate"
//MISE tags=["check"]

import { writeBindings } from '@abi/bindings';

await writeBindings({ check: true });
