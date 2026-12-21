import type { AnyICDef } from './types'
import { IC_74LS00 } from './74LS00'
import { IC_74LS01 } from './74LS01'
import { IC_74LS02 } from './74LS02'
import { IC_74LS03 } from './74LS03'
import { IC_74LS04 } from './74LS04'
import { IC_74LS08 } from './74LS08'
import { IC_74LS10 } from './74LS10'
import { IC_74LS11 } from './74LS11'
import { IC_74LS14 } from './74LS14'
import { IC_74LS20 } from './74LS20'
import { IC_74LS21 } from './74LS21'
import { IC_74LS27 } from './74LS27'
import { IC_74LS30 } from './74LS30'
import { IC_74LS32 } from './74LS32'
import { IC_74LS42 } from './74LS42'
import { IC_74LS47 } from './74LS47'
import { IC_74LS48 } from './74LS48'
import { IC_74LS86 } from './74LS86'
import { IC_74LS266 } from './74LS266'
import { IC_74LS138 } from './74LS138'
import { IC_74LS139 } from './74LS139'
import { IC_74LS147 } from './74LS147'
import { IC_74LS148 } from './74LS148'
import { IC_74LS151 } from './74LS151'
import { IC_74LS153 } from './74LS153'
import { IC_74LS154 } from './74LS154'
import { IC_74LS157 } from './74LS157'
import { IC_74LS158 } from './74LS158'
import { IC_74LS73 } from './74LS73'
import { IC_74LS74 } from './74LS74'
import { IC_74LS75 } from './74LS75'
import { IC_74LS76 } from './74LS76'
import { IC_74LS83 } from './74LS83'
import { IC_74LS85 } from './74LS85'
import { IC_74LS90 } from './74LS90'
import { IC_74LS92 } from './74LS92'
import { IC_74LS93 } from './74LS93'
import { IC_74LS107 } from './74LS107'
import { IC_74LS112 } from './74LS112'
import { IC_74LS125 } from './74LS125'
import { IC_74LS126 } from './74LS126'
import { IC_74LS160 } from './74LS160'
import { IC_74LS161 } from './74LS161'
import { IC_74LS162 } from './74LS162'
import { IC_74LS163 } from './74LS163'
import { IC_74LS164 } from './74LS164'
import { IC_74LS165 } from './74LS165'
import { IC_74LS166 } from './74LS166'
import { IC_74LS173 } from './74LS173'
import { IC_74LS174 } from './74LS174'
import { IC_74LS175 } from './74LS175'
import { IC_74LS181 } from './74LS181'
import { IC_74LS190 } from './74LS190'
import { IC_74LS191 } from './74LS191'
import { IC_74LS192 } from './74LS192'
import { IC_74LS193 } from './74LS193'
import { IC_74LS194 } from './74LS194'
import { IC_74LS240 } from './74LS240'
import { IC_74LS241 } from './74LS241'
import { IC_74LS244 } from './74LS244'
import { IC_74LS245 } from './74LS245'
import { IC_74LS251 } from './74LS251'
import { IC_74LS257 } from './74LS257'
import { IC_74LS273 } from './74LS273'
import { IC_74LS279 } from './74LS279'
import { IC_74LS283 } from './74LS283'
import { IC_74LS373 } from './74LS373'
import { IC_74LS374 } from './74LS374'
import { IC_74LS377 } from './74LS377'
import { IC_74LS393 } from './74LS393'
import { IC_74LS595 } from './74LS595'
import { IC_74LS688 } from './74LS688'
import { IC_74189 } from './74189'
import { IC_AT28C16 } from './AT28C16'
import { IC_AT28C64 } from './AT28C64'
import { IC_AT28C128 } from './AT28C128'
import { IC_AT28C256 } from './AT28C256'
import { IC_AT28C512 } from './AT28C512'
import { IC_HM6264 } from './HM6264'
import { IC_HM62256 } from './HM62256'
import { IC_CY7C199 } from './CY7C199'
import { IC_NE555 } from './NE555'

export type { ICDef, AnyICDef, PinDef, PinRole, ICCategory, EvalContext, EvalResult, LogicLevel } from './types'

/**
 * Central IC Registry.
 * To add a new chip: create `src/ics/<chip>.ts` and append it to `IC_LIST` below.
 */
const IC_LIST: readonly AnyICDef[] = [
  IC_74LS00,
  IC_74LS01,
  IC_74LS02,
  IC_74LS03,
  IC_74LS04,
  IC_74LS08,
  IC_74LS10,
  IC_74LS11,
  IC_74LS14,
  IC_74LS20,
  IC_74LS21,
  IC_74LS27,
  IC_74LS30,
  IC_74LS32,
  IC_74LS42,
  IC_74LS47,
  IC_74LS48,
  IC_74LS86,
  IC_74LS266,
  IC_74LS138,
  IC_74LS139,
  IC_74LS147,
  IC_74LS148,
  IC_74LS151,
  IC_74LS153,
  IC_74LS154,
  IC_74LS157,
  IC_74LS158,
  IC_74LS160,
  IC_74LS73,
  IC_74LS74,
  IC_74LS75,
  IC_74LS76,
  IC_74LS83,
  IC_74LS85,
  IC_74LS90,
  IC_74LS92,
  IC_74LS93,
  IC_74LS107,
  IC_74LS112,
  IC_74LS125,
  IC_74LS126,
  IC_74LS161,
  IC_74LS162,
  IC_74LS163,
  IC_74LS164,
  IC_74LS165,
  IC_74LS166,
  IC_74LS173,
  IC_74LS174,
  IC_74LS175,
  IC_74LS181,
  IC_74LS190,
  IC_74LS191,
  IC_74LS192,
  IC_74LS193,
  IC_74LS194,
  IC_74LS240,
  IC_74LS241,
  IC_74LS244,
  IC_74LS245,
  IC_74LS251,
  IC_74LS257,
  IC_74LS273,
  IC_74LS279,
  IC_74LS283,
  IC_74LS373,
  IC_74LS374,
  IC_74LS377,
  IC_74LS393,
  IC_74LS595,
  IC_74LS688,
  IC_74189,
  IC_AT28C16,
  IC_AT28C64,
  IC_AT28C128,
  IC_AT28C256,
  IC_AT28C512,
  IC_HM6264,
  IC_HM62256,
  IC_CY7C199,
  IC_NE555,
]

export const IC_REGISTRY: ReadonlyMap<string, AnyICDef> = new Map(IC_LIST.map((ic) => [ic.id, ic]))

export function getICDef(id: string): AnyICDef | undefined {
  return IC_REGISTRY.get(id)
}

export function listICDefs(): readonly AnyICDef[] {
  return IC_LIST
}