"use client";

import { useState, useRef, useEffect, useId } from "react";
import { Check, ChevronDown, Loader2, Search, X } from "lucide-react";
import { DISTRICT_ALIASES } from "../lib/agri-options";

export interface SearchableOption {
  value: string;
  label: string;
}

interface SearchableSelectProps {
  id?: string;
  label?: string;
  required?: boolean;
  value: string;
  onChange: (value: string) => void;
  options: (string | SearchableOption)[];
  placeholder?: string;
  emptyMessage?: string;
  disabled?: boolean;
  loading?: boolean;
  errorMessage?: string | null;
  aliases?: Record<string, string>;
  allowOther?: boolean;
  otherPlaceholder?: string;
  className?: string;
}

function normalizeOptions(
  opts: (string | SearchableOption)[]
): SearchableOption[] {
  return opts.map((opt) =>
    typeof opt === "string" ? { value: opt, label: opt } : opt
  );
}

export default function SearchableSelect({
  id,
  label,
  required = false,
  value,
  onChange,
  options,
  placeholder = "Select an option...",
  emptyMessage = "No matching options found",
  disabled = false,
  loading = false,
  errorMessage = null,
  aliases = DISTRICT_ALIASES,
  allowOther = false,
  otherPlaceholder = "Enter custom value...",
  className = "",
}: SearchableSelectProps) {
  const generatedId = useId();
  const inputId = id || generatedId;
  const listboxId = `${inputId}-listbox`;

  const normalized = normalizeOptions(options);
  const selectedOption = normalized.find((o) => o.value === value);

  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(0);
  const [isOtherMode, setIsOtherMode] = useState(
    Boolean(allowOther && value && !selectedOption)
  );

  const containerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!allowOther) {
      setIsOtherMode(false);
      return;
    }
    if (value && !normalized.some((o) => o.value === value)) {
      setIsOtherMode(true);
    }
  }, [allowOther, normalized, value]);

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setIsOpen(false);
        setSearchTerm("");
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const trimmedSearch = searchTerm.trim().toLowerCase();
  const compactSearch = trimmedSearch.replace(/[\s-]+/g, "");
  const aliasTargets = new Set<string>();
  if (trimmedSearch && aliases) {
    for (const [aliasKey, canonical] of Object.entries(aliases)) {
      if (
        aliasKey.includes(trimmedSearch) ||
        aliasKey.replace(/[\s-]+/g, "").includes(compactSearch)
      ) {
        aliasTargets.add(canonical.toLowerCase());
      }
    }
  }

  const filtered = normalized.filter((opt) => {
    if (!trimmedSearch) return true;
    const lowerLabel = opt.label.toLowerCase();
    const lowerVal = opt.value.toLowerCase();
    return (
      lowerLabel.includes(trimmedSearch) ||
      lowerVal.includes(trimmedSearch) ||
      aliasTargets.has(lowerLabel) ||
      aliasTargets.has(lowerVal)
    );
  });

  const displayOptions = allowOther
    ? [...filtered, { value: "__OTHER__", label: "Other (specify)" }]
    : filtered;

  useEffect(() => {
    setHighlightedIndex(0);
  }, [searchTerm, isOpen]);

  const openDropdown = () => {
    if (disabled) return;
    setIsOpen(true);
    setTimeout(() => {
      searchInputRef.current?.focus();
    }, 10);
  };

  const selectOption = (opt: SearchableOption) => {
    if (opt.value === "__OTHER__") {
      setIsOtherMode(true);
      onChange("");
      setIsOpen(false);
      setSearchTerm("");
      return;
    }
    setIsOtherMode(false);
    onChange(opt.value);
    setIsOpen(false);
    setSearchTerm("");
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === "Enter" || e.key === " " || e.key === "ArrowDown") {
        e.preventDefault();
        openDropdown();
      }
      return;
    }

    if (e.key === "Escape") {
      e.preventDefault();
      setIsOpen(false);
      setSearchTerm("");
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        displayOptions.length === 0 ? 0 : (prev + 1) % displayOptions.length
      );
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setHighlightedIndex((prev) =>
        displayOptions.length === 0
          ? 0
          : (prev - 1 + displayOptions.length) % displayOptions.length
      );
    } else if (e.key === "Enter") {
      e.preventDefault();
      const target = displayOptions[highlightedIndex];
      if (target) {
        selectOption(target);
      }
    }
  };

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {label && (
        <label
          htmlFor={inputId}
          className="mb-1.5 block text-xs font-bold text-[#12351A]"
        >
          {label}
          {required && <span className="ml-1 text-[#F93E3E]">*</span>}
        </label>
      )}

      {/* Trigger button */}
      <div className="relative flex items-center">
        <button
          id={inputId}
          type="button"
          disabled={disabled}
          onClick={() => (isOpen ? setIsOpen(false) : openDropdown())}
          onKeyDown={handleKeyDown}
          aria-haspopup="listbox"
          aria-expanded={isOpen}
          aria-controls={listboxId}
          className={`flex w-full items-center justify-between rounded-xl border border-[#16591B]/20 bg-white/90 px-3.5 py-2.5 text-left text-sm transition focus:border-[#16591B] focus:outline-none focus:ring-2 focus:ring-[#1DE527]/40 disabled:cursor-not-allowed disabled:bg-white/50 disabled:opacity-60 ${
            value || isOtherMode ? "text-[#12351A]" : "text-[#52715A]/75"
          }`}
        >
          <span className="truncate pr-6">
            {isOtherMode
              ? "Other (custom)"
              : selectedOption
              ? selectedOption.label
              : value || placeholder}
          </span>
        </button>

        <div className="pointer-events-none absolute right-2.5 flex items-center gap-1">
          {(value || isOtherMode) && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setIsOtherMode(false);
                onChange("");
                setSearchTerm("");
              }}
              aria-label={`Clear ${label || "selection"}`}
              className="pointer-events-auto rounded-md p-1 text-[#52715A] hover:bg-[#16591B]/10 hover:text-[#12351A]"
            >
              <X size={14} />
            </button>
          )}
          <ChevronDown
            size={16}
            className={`text-[#52715A] transition-transform ${
              isOpen ? "rotate-180" : ""
            }`}
          />
        </div>
      </div>

      {/* Custom "Other" input when selected */}
      {isOtherMode && (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={otherPlaceholder}
          className="mt-2 w-full rounded-xl border border-[#16591B]/20 bg-white px-3.5 py-2 text-sm text-[#12351A] outline-none focus:border-[#16591B] focus:ring-2 focus:ring-[#1DE527]/40"
        />
      )}

      {/* Dropdown panel */}
      {isOpen && (
        <div className="absolute z-50 mt-1.5 w-full overflow-hidden rounded-2xl border border-[#16591B]/20 bg-white shadow-xl">
          <div className="flex items-center gap-2 border-b border-[#16591B]/10 bg-[#F2F2E7]/60 px-3 py-2">
            <Search size={14} className="shrink-0 text-[#52715A]" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Type to search..."
              aria-label={`Search ${label || "options"}`}
              className="w-full bg-transparent text-sm text-[#12351A] placeholder:text-[#52715A]/70 focus:outline-none"
            />
          </div>

          <ul
            id={listboxId}
            role="listbox"
            className="max-h-56 overflow-y-auto py-1"
          >
            {loading ? (
              <li className="flex items-center justify-center gap-2 px-3.5 py-4 text-xs text-[#52715A]">
                <Loader2 size={14} className="animate-spin" /> Loading options...
              </li>
            ) : errorMessage ? (
              <li className="px-3.5 py-3 text-center text-xs font-medium text-red-600">
                {errorMessage}
              </li>
            ) : displayOptions.length === 0 ? (
              <li className="px-3.5 py-3 text-center text-xs text-[#52715A]">
                {emptyMessage}
              </li>
            ) : (
              displayOptions.map((opt, idx) => {
                const isSelected =
                  opt.value === "__OTHER__"
                    ? isOtherMode
                    : opt.value === value;
                const isHighlighted = idx === highlightedIndex;
                return (
                  <li
                    key={opt.value}
                    role="option"
                    aria-selected={isSelected}
                    onMouseEnter={() => setHighlightedIndex(idx)}
                    onClick={() => selectOption(opt)}
                    className={`flex cursor-pointer items-center justify-between px-3.5 py-2.5 text-sm transition ${
                      isHighlighted
                        ? "bg-[#16591B]/10 text-[#12351A]"
                        : "text-[#12351A]"
                    } ${isSelected ? "font-bold text-[#16591B]" : ""}`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {isSelected && (
                      <Check size={14} className="shrink-0 text-[#16591B]" />
                    )}
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
