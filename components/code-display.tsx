"use client"

import { useEffect, useRef, useLayoutEffect, useState } from "react"
import Prism from "prismjs"
import "prismjs/components/prism-java"
import "./prism-frc-theme.css" // Custom theme
import { FileOutput } from "@/lib/types"
import { changedLines } from "@/lib/line-diff"

/** The lines that just changed in one file, lit up for a moment so the change is easy to find. */
interface Flash {
  filename: string
  lines: number[]
  /** Restarts the fade when the same lines change again. */
  id: number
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
  // The code each file showed last, to find the lines a form change touched.
  const shownCode = useRef(new Map<string, string[]>())

  useLayoutEffect(() => {
    suppressResizeObserverErrors()

    // Clean up
    return () => {
      console.error = console.error
    }
  }, [])

  // Process code whenever it changes
  useEffect(() => {
    // Get the code
    var code = files[activeIndex].content;
    // Split code into imports and implementation
    const lines = code.split("\n")

    // Find where imports end (look for the last import statement)
    let importEndIndex = 0
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim()
      if (line.startsWith("import ")) {
        importEndIndex = i + 1 // Set to the line after the import
      }
    }

    // If we have package declaration but no imports, set importEndIndex after the package
    if (importEndIndex === 0) {
      for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim()
        if (line.startsWith("package ")) {
          importEndIndex = i + 1
          break
        }
      }
    }

    // Skip any blank lines after the last import
    while (importEndIndex < lines.length && lines[importEndIndex].trim() === "") {
      importEndIndex++
    }

    const importLines = lines.slice(0, importEndIndex)
    const implementationLines = lines.slice(importEndIndex)

    // Determine if we have imports to show/hide
    const importsExist = importLines.some((line) => line.trim().startsWith("import "))
    setHasImports(importsExist)

    // Count imports for display
    const actualImportCount = importLines.filter((l) => l.trim().startsWith("import ")).length
    setImportCount(actualImportCount)

    // Set line offset for numbering
    setLineOffset(importLines.length)

    // Light up the lines this change touched. A new file, or a change to most of the file (such as
    // a new mechanism type), has nothing to point at, so it shows without the highlight.
    const filename = files[activeIndex].filename
    const before = shownCode.current.get(filename)
    shownCode.current.set(filename, implementationLines)
    if (before && before.join("\n") !== implementationLines.join("\n")) {
      const changed = changedLines(before, implementationLines)
      if (changed.length > 0 && changed.length <= implementationLines.length / 2) {
        setFlash({ filename, lines: changed, id: Date.now() })
      }
    }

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
        {flash?.filename === files[activeIndex]?.filename &&
          flash.lines.map((line) => (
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
