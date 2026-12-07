#!/usr/bin/env bun
//MISE description="Write the bindings from the wasm and its headers"

import { writeBindings } from '@abi/bindings';

await writeBindings({ check: false });
