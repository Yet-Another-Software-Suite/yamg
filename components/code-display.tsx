"use client"

import { useEffect, useRef, useLayoutEffect, useState } from "react"
import Prism from "prismjs"
import "prismjs/components/prism-java"
import "./prism-frc-theme.css" // Custom theme
import { FileOutput } from "@/lib/types"
import { changedLines } from "@/lib/line-diff"

/** The lines that just changed in each file, lit up for a moment so the change is easy to find. */
interface Flash {
  /** The changed lines of each file, by its place in the file list. */
  lines: Map<number, number[]>
  /** Restarts the fade when the same lines change again. */
  id: number
}

/**
 * How long after a form change to compare the code. One change can regenerate the code a few
 * times, such as a new mechanism type that also renames the class and resets the gains, so the
 * highlight waits for all of them and lights up everything the change did.
 */
const SETTLE_MS = 150

/** A file's lines, split into the package and imports (hidden) and the code shown. */
function splitCode(code: string): { importLines: string[]; implementationLines: string[] } {
  const lines = code.split("\n")

  // Find where imports end (look for the last import statement)
  let importEndIndex = 0
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].trim().startsWith("import ")) {
      importEndIndex = i + 1 // Set to the line after the import
    }
  }

  // If we have package declaration but no imports, set importEndIndex after the package
  if (importEndIndex === 0) {
    for (let i = 0; i < lines.length; i++) {
      if (lines[i].trim().startsWith("package ")) {
        importEndIndex = i + 1
        break
      }
    }
  }

  // Skip any blank lines after the last import
  while (importEndIndex < lines.length && lines[importEndIndex].trim() === "") {
    importEndIndex++
  }

  return { importLines: lines.slice(0, importEndIndex), implementationLines: lines.slice(importEndIndex) }
}

function suppressResizeObserverErrors() {
  const originalConsoleError = console.error
  console.error = (...args) => {
    if (
      args[0]?.includes?.("ResizeObserver loop") ||
      (typeof args[0] === "string" && args[0].includes("ResizeObserver loop"))
    ) {
      return
    }
    originalConsoleError.apply(console, args)
  }
}

interface CodeDisplayProps {
  files: FileOutput[];
  activeIndex: number
  language: string
}

export default function CodeDisplay({ files, activeIndex, language }: CodeDisplayProps) {
  const codeRef = useRef<HTMLPreElement>(null)
  const [displayCode, setDisplayCode] = useState("")
  const [importCount, setImportCount] = useState(0)
  const [lineOffset, setLineOffset] = useState(0)
  const [lineNumbers, setLineNumbers] = useState([0])
  const [hasImports, setHasImports] = useState(false)
  const [flash, setFlash] = useState<Flash | null>(null)
  // Each file's code before the latest form change, by its place in the file list, to find the
  // lines the change touched. Keyed by place, not name, since a new mechanism type renames the
  // subsystem's file.
  const baseline = useRef<string[][] | null>(null)
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latestFiles = useRef(files)
  latestFiles.current = files

  useLayoutEffect(() => {
    suppressResizeObserverErrors()

    // Clean up
    return () => {
      console.error = console.error
    }
  }, [])

  // Process code whenever it changes
  useEffect(() => {
    const { importLines, implementationLines } = splitCode(files[activeIndex].content)

    // Determine if we have imports to show/hide
    const importsExist = importLines.some((line) => line.trim().startsWith("import "))
    setHasImports(importsExist)

    // Count imports for display
    const actualImportCount = importLines.filter((l) => l.trim().startsWith("import ")).length
    setImportCount(actualImportCount)

    // Set line offset for numbering
    setLineOffset(importLines.length)

    // Create the display code - always hide imports
    setDisplayCode(implementationLines.join("\n"))

    // Generate line numbers based on the current display code
    setLineNumbers(displayCode.split("\n").map((_, index) => index + lineOffset + 1));
    requestAnimationFrame(()=>{
      if(codeRef.current)
      {
        try{
          Prism.highlightElement(codeRef.current, false)
        }catch(e) {
          console.warn("Prism highlighting error:", e);
        }
      }
    })
  }, [files, activeIndex])

  // Light up the lines each form change touched, in every file, once the code settles.
  useEffect(() => {
    if (baseline.current === null) {
      baseline.current = files.map((f) => splitCode(f.content).implementationLines)
      return
    }
    if (settleTimer.current) return // The change is still regenerating: compare once it settles.
    settleTimer.current = setTimeout(() => {
      settleTimer.current = null
      const before = baseline.current ?? []
      const after = latestFiles.current.map((f) => splitCode(f.content).implementationLines)
      baseline.current = after
      const lines = new Map<number, number[]>()
      after.forEach((code, i) => {
        const changed = changedLines(before[i] ?? [], code)
        if (changed.length > 0) lines.set(i, changed)
      })
      if (lines.size > 0) setFlash({ lines, id: Date.now() })
    }, SETTLE_MS)
  }, [files])

  useEffect(() => () => {
    if (settleTimer.current) clearTimeout(settleTimer.current)
  }, [])

  // The highlight belongs to the change that made it: switching files drops it, so it doesn't play
  // again on the file switched to, and so does its fade ending (1.8 s in globals.css).
  useEffect(() => setFlash(null), [activeIndex])
  useEffect(() => {
    if (!flash) return
    const timer = setTimeout(() => setFlash(null), 1800)
    return () => clearTimeout(timer)
  }, [flash])

  useEffect(() => {
    setLineNumbers(displayCode.split("\n").map((_, index) => index + lineOffset + 1));
  }, [displayCode])

  return (
    <div className="relative rounded-sm border border-l-[3px] border-l-primary overflow-hidden code-container">
      {hasImports && (
        <div className="flex justify-between items-center p-2 bg-secondary border-b border-border">
          <span className="font-mono text-xs uppercase tracking-wider text-muted-foreground">{`${importCount} imports hidden`}</span>
        </div>
      )}

      <div className="relative flex">
        {/* The lines that just changed. They sit over the code, below the text's contrast, and fade out. */}
        {flash?.lines.get(activeIndex)?.map((line) => (
            <div
              key={`${flash.id}-${line}`}
              aria-hidden="true"
              className="code-line-flash pointer-events-none absolute inset-x-0"
              style={{ top: `calc(1em + ${line * 1.5}em)`, height: "1.5em" }}
            />
          ))}
        {/* Line numbers */}
        <div className="line-numbers p-4 text-right select-none">
          {lineNumbers.map((num, index) => (
            <div key={`line-${index}`} className="leading-6">
              {num}
            </div>
          ))}
        </div>

        {/* Code content */}
        <pre className={`language-${language} p-4 overflow-x-auto flex-1 leading-6`}>
          <code ref={codeRef} className={`language-${language}`}>{displayCode}</code>
        </pre>
      </div>
    </div>
  )
}
