#!/usr/bin/env node
import { dirname, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { generate } from './generate.mjs'

const file = resolve(process.argv[2] ?? 'flow.config.mjs')
const { default: config } = await import(pathToFileURL(file))
console.log(pathToFileURL(generate(config, dirname(file))).href)
