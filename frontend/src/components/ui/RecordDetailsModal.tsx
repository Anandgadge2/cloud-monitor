"use client";

import React, { useEffect, useState } from "react";
import { AlertCircle, ExternalLink, Eye, Loader2 } from "lucide-react";
import { Modal } from "./Modal";
import { getProtectedApiPath, openApiDocument } from "@/lib/api";
import { cn } from "@/lib/utils";

export interface DetailField {
  label: string;
  value: React.ReactNode;
  mono?: boolean;
  fullWidth?: boolean;
  href?: string;
}

export interface DetailSection {
  title: string;
  icon?: React.ComponentType<{ className?: string }>;
  fields: DetailField[];
}

export function formatRecordId(prefix: string, id: string, index?: number): string {
  const clean = id.replace(/[^a-zA-Z0-9]/g, "").toUpperCase();
  if (clean.length >= 6 && !/^DEMO\d*$/.test(clean)) {
    return `${prefix}-${clean.slice(-6)}`;
  }
  return `${prefix}-${String((index ?? 0) + 1).padStart(3, "0")}`;
}

export function RecordIdButton({
  idLabel,
  onClick,
  title,
  className,
}: {
  idLabel: string;
  onClick: () => void;
  title?: string;
  className?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title ?? `View details for ${idLabel}`}
      className={cn(
        "font-mono font-bold text-[#0f295c] hover:text-[#b94700] hover:underline underline-offset-2 transition-colors cursor-pointer text-left whitespace-nowrap",
        className,
      )}
    >
      {idLabel}
    </button>
  );
}

export function ViewEyeButton({
  onClick,
  label = "View details",
}: {
  onClick: () => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-600 hover:border-[#0f295c]/40 hover:bg-slate-50 hover:text-[#0f295c] transition-colors cursor-pointer"
    >
      <Eye className="w-4 h-4" />
    </button>
  );
}

export function RecordDetailsModal({
  open,
  onClose,
  title,
  subtitle,
  icon,
  sections,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: React.ComponentType<{ className?: string }>;
  sections: DetailSection[];
  children?: React.ReactNode;
  footer?: React.ReactNode;
}) {
  const [openingHref, setOpeningHref] = useState<string | null>(null);
  const [docError, setDocError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) {
      setOpeningHref(null);
      setDocError(null);
    }
  }, [open]);

  const handleOpenLink = async (
    event: React.MouseEvent<HTMLAnchorElement>,
    href: string,
  ) => {
    if (!getProtectedApiPath(href)) return;
    event.preventDefault();
    setDocError(null);
    setOpeningHref(href);
    try {
      await openApiDocument(href);
    } catch (err) {
      setDocError(
        err instanceof Error ? err.message : "Unable to open document.",
      );
    } finally {
      setOpeningHref((prev) => (prev === href ? null : prev));
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      icon={icon}
      size="xl"
    >
      <div className="space-y-5 text-xs">
        {docError && (
          <div
            role="alert"
            className="flex items-start gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-medium text-rose-800"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600 mt-0.5" />
            <span>{docError}</span>
          </div>
        )}
        {sections.map((section) => {
          const SectionIcon = section.icon;
          return (
            <section
              key={section.title}
              className="rounded-xl border border-slate-200 overflow-hidden"
            >
              <div className="flex items-center gap-2 bg-slate-50 px-4 py-2.5 border-b border-slate-200">
                {SectionIcon && (
                  <SectionIcon className="w-3.5 h-3.5 text-[#0f295c]" />
                )}
                <h3 className="font-bold text-slate-800">{section.title}</h3>
              </div>
              <dl className="grid gap-x-4 gap-y-3 p-4 sm:grid-cols-2">
                {section.fields.map((field) => (
                  <div
                    key={field.label}
                    className={field.fullWidth ? "sm:col-span-2 min-w-0" : "min-w-0"}
                  >
                    <dt className="text-[11px] font-medium text-slate-500">
                      {field.label}
                    </dt>
                    <dd
                      className={cn(
                        "mt-0.5 text-sm font-semibold text-slate-900 break-words",
                        field.mono && "font-mono text-xs",
                      )}
                    >
                      {field.href ? (
                        <a
                          href={field.href}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => void handleOpenLink(e, field.href!)}
                          aria-busy={openingHref === field.href}
                          className="inline-flex items-center gap-1 text-[#0f295c] hover:text-[#b94700] hover:underline"
                        >
                          {field.value}
                          {openingHref === field.href ? (
                            <Loader2 className="w-3 h-3 shrink-0 animate-spin" />
                          ) : (
                            <ExternalLink className="w-3 h-3 shrink-0" />
                          )}
                        </a>
                      ) : (
                        field.value || "—"
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          );
        })}

        {children}

        <div className="flex flex-wrap items-center justify-end gap-2.5 pt-3 border-t border-slate-200">
          {footer}
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </Modal>
  );
}
