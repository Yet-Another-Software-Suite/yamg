"use client";

import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Check, ClipboardCopy, FilePlus2, Download, Link } from "lucide-react";
import JSZip from "jszip";
import FileSaver from "file-saver";
import CodeDisplay from "@/components/code-display";
import type { FileOutput } from "@/lib/types";
import { useState } from "react";

/** How long Download All takes to list the files it packs, so each one can be read. */
const PACKING_MS = 700;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

interface Props {
  files: FileOutput[];
  activeIndex: number;
  onSelect: (i: number) => void;
  isGenerating: boolean;
  error: string | null;
  /** Copy a link that loads the form as it is now. */
  onCopyLink?: () => Promise<void>;
}

export default function GeneratedCodePanel({
  files,
  activeIndex,
  onSelect,
  isGenerating,
  error,
  onCopyLink,
}: Props) {
  const [linkCopied, setLinkCopied] = useState(false);
  const copyLink = async () => {
    if (!onCopyLink) return;
    await onCopyLink();
    setLinkCopied(true);
    setTimeout(() => setLinkCopied(false), 2000);
  };
  const [codeCopied, setCodeCopied] = useState(false);
  const copyToClipboard = async (content: string) => {
    await navigator.clipboard.writeText(content);
    setCodeCopied(true);
    setTimeout(() => setCodeCopied(false), 2000);
  };
  // Download All lists each file as it packs it: how many are packed, or null when not downloading.
  const [packed, setPacked] = useState<number | null>(null);
  const [savedZip, setSavedZip] = useState<string | null>(null);
  // Filenames are relative to src/main/java/first/robot, for example "subsystems/Arm.java".
  const baseName = (file: FileOutput) => file.filename.split("/").pop() ?? file.filename;
  const downloadFile = (file: FileOutput) =>
    FileSaver.saveAs(
      new Blob([file.content], { type: "text/plain" }),
      baseName(file),
    );
  const downloadAll = async () => {
    const zip = new JSZip();
    files.forEach((f) => zip.file(`src/main/java/first/robot/${f.filename}`, f.content));
    const zipName = `${baseName(files[0]).replace(/\.java$/, "")}.zip`;
    const blob = zip.generateAsync({ type: "blob" });
    // Tick off each file while the zip builds, so it is clear what goes into the project.
    setSavedZip(null);
    setPacked(0);
    const step = PACKING_MS / files.length;
    for (let i = 1; i <= files.length; i++) {
      await wait(step);
      setPacked(i);
    }
    FileSaver.saveAs(await blob, zipName);
    setPacked(null);
    setSavedZip(zipName);
    setTimeout(() => setSavedZip(null), 3000);
  };

  if (isGenerating) {
    return (
      <Card className="p-6 text-center">
        <div className="flex justify-center items-center">
          <div className="motion-safe:animate-spin motion-reduce:animate-pulse rounded-full h-12 w-12 border-t-2 border-b-2 border-primary"></div>
          <p className="ml-3">Generating code...</p>
        </div>
      </Card>
    );
  }

  if (error) {
    return (
      <Card className="p-6 text-center">
        <p className="text-red-500">{error}</p>
      </Card>
    );
  }

  // The first code is still on its way: show where it will be, in its shape.
  if (!files.length) {
    return <CodeSkeleton />;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
        <div className="flex flex-wrap gap-2">
          {files.map((f, i) => (
            <Button
              key={i}
              variant={i === activeIndex ? "default" : "outline"}
              size="sm"
              onClick={() => onSelect(i)}
            >
              {f.filename}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap gap-2 w-full sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
          <Button
            variant="outline"
            size="sm"
            onClick={() => copyToClipboard(files[activeIndex].content)}
          >
            {codeCopied ? <Check className="h-4 w-4" /> : <ClipboardCopy className="h-4 w-4" />}
            {codeCopied ? "Copied" : "Copy"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => downloadFile(files[activeIndex])}
          >
            <FilePlus2 className="h-4 w-4" /> Save File
          </Button>
          {onCopyLink && (
            <Button variant="outline" size="sm" onClick={copyLink} title="Copy a link that opens YAMG with this form filled in">
              {linkCopied ? <Check className="h-4 w-4" /> : <Link className="h-4 w-4" />}
              {linkCopied ? "Link Copied" : "Copy Link"}
            </Button>
          )}
          <Button variant="default" size="sm" onClick={downloadAll} disabled={packed !== null}>
            <Download className="h-4 w-4" /> {packed !== null ? "Packing..." : "Download All"}
          </Button>
        </div>
      </div>
      <div aria-live="polite">
        {packed !== null && (
          <Card className="p-4">
            <p className="mb-2 text-sm font-medium">Packing your project</p>
            <ul className="space-y-1 font-mono text-sm">
              {files.map((f, i) => (
                <li key={f.filename} className={i < packed ? "text-foreground" : "text-muted-foreground"}>
                  <Check className={`mr-2 inline h-4 w-4 text-primary ${i < packed ? "" : "invisible"}`} />
                  src/main/java/first/robot/{f.filename}
                </li>
              ))}
            </ul>
          </Card>
        )}
        {savedZip && (
          <p className="text-sm text-muted-foreground">
            <Check className="mr-1 inline h-4 w-4 text-primary" />
            Saved <span className="font-mono">{savedZip}</span>. Unzip it into your project&apos;s folder.
          </p>
        )}
      </div>
      <CodeDisplay files={files}
                   activeIndex={activeIndex}
                   language="java" />
    </div>
  );
}

/** Stands in for the code while the first code generates, shaped like it so nothing jumps. */
function CodeSkeleton() {
  const widths = ["w-2/5", "w-3/5", "w-1/2", "w-4/5", "w-2/3", "w-1/3", "w-3/4", "w-1/2", "w-3/5", "w-2/5"];
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Generating code">
      <div className="flex gap-2">
        <div className="h-9 w-48 rounded-md bg-muted motion-safe:animate-pulse" />
        <div className="h-9 w-32 rounded-md bg-muted motion-safe:animate-pulse" />
      </div>
      <div className="code-container space-y-3 rounded-sm border border-l-[3px] border-l-primary p-4">
        {widths.map((w, i) => (
          <div key={i} className={`h-3 ${w} rounded bg-white/10 motion-safe:animate-pulse`} />
        ))}
      </div>
    </div>
  );
}
