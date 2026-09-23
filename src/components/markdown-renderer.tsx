import React from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { ExternalLink } from 'lucide-react'

interface MarkdownRendererProps {
  content: string
  className?: string
}

/**
 * Renderizador de Markdown rico customizado para o agente Ô Vila!
 * Suporta tabelas GFM, negrito, itálico, cabeçalhos, listas, blocos de código e links.
 * Remove whitespace-pre-wrap para permitir alinhamento natural de tabelas e parágrafos.
 */
export const MarkdownRenderer: React.FC<MarkdownRendererProps> = ({ content, className = '' }) => {
  return (
    <div
      className={`prose prose-sm max-w-none text-slate-800 leading-relaxed break-words
        prose-headings:font-bold prose-headings:text-slate-900 prose-headings:tracking-tight
        prose-h1:text-base prose-h1:mt-3 prose-h1:mb-2 prose-h1:border-b prose-h1:border-slate-200 prose-h1:pb-1
        prose-h2:text-sm prose-h2:mt-3 prose-h2:mb-1.5 prose-h2:text-teal-900
        prose-h3:text-xs prose-h3:mt-2.5 prose-h3:mb-1 prose-h3:text-slate-800
        prose-p:my-1.5 prose-p:leading-relaxed
        prose-strong:font-bold prose-strong:text-slate-900
        prose-ul:my-1.5 prose-ul:pl-5 prose-ul:list-disc
        prose-ol:my-1.5 prose-ol:pl-5 prose-ol:list-decimal
        prose-li:my-0.5
        prose-code:text-teal-800 prose-code:bg-teal-50 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded prose-code:text-[12px] prose-code:font-mono prose-code:before:content-none prose-code:after:content-none
        prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:p-3 prose-pre:rounded-lg prose-pre:my-2 prose-pre:overflow-x-auto
        prose-blockquote:border-l-4 prose-blockquote:border-teal-500 prose-blockquote:pl-3 prose-blockquote:italic prose-blockquote:text-slate-600 prose-blockquote:my-2
        prose-hr:my-3 prose-hr:border-slate-200
        ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Tabelas GFM completas com scroll horizontal, zebra striping e cabeçalho destacado
          table: ({ children }) => (
            <div className="my-3 overflow-x-auto rounded-lg border border-teal-200/80 bg-white shadow-xs">
              <table className="w-full min-w-full text-xs text-left border-collapse not-prose">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-teal-50 text-teal-950 font-bold border-b border-teal-200 uppercase tracking-wider text-[11px]">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-slate-100 text-slate-700">{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-slate-50/80 transition-colors odd:bg-white even:bg-slate-50/50">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-3 py-2 font-semibold text-teal-900 text-left border-r last:border-r-0 border-teal-100/60">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3 py-2 text-slate-700 border-r last:border-r-0 border-slate-100 align-top">
              {children}
            </td>
          ),
          // Links abrem em nova aba com segurança
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-0.5 text-teal-700 hover:text-teal-800 underline underline-offset-2 font-medium"
            >
              <span>{children}</span>
              <ExternalLink className="w-3 h-3 inline-block ml-0.5 opacity-70" />
            </a>
          ),
          // Parágrafo sem margens extras quando contido
          p: ({ children }) => <p className="my-1.5 leading-relaxed">{children}</p>,
        }}
      >
        {content}
      </ReactMarkdown>
    </div>
  )
}

export default MarkdownRenderer
