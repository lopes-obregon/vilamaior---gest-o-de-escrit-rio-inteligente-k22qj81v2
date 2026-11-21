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
  // Normalização defensiva: protege contra null, undefined ou tipos não-string
  const safeContent = typeof content === 'string' ? content : String(content ?? '')

  if (!safeContent.trim()) {
    return null
  }

  return (
    <div
      className={`prose prose-sm max-w-none min-w-0 text-slate-800 leading-relaxed break-words [overflow-wrap:anywhere] [word-break:break-word]
        prose-headings:font-bold prose-headings:text-slate-900 prose-headings:tracking-tight
        prose-h1:text-base prose-h1:font-extrabold prose-h1:mt-4 prose-h1:mb-2 prose-h1:border-b prose-h1:border-slate-200 prose-h1:pb-1.5 prose-h1:text-slate-900
        prose-h2:text-sm prose-h2:font-bold prose-h2:mt-3.5 prose-h2:mb-1.5 prose-h2:text-emerald-950
        prose-h3:text-xs prose-h3:font-bold prose-h3:mt-2.5 prose-h3:mb-1 prose-h3:text-slate-800 uppercase prose-h3:tracking-wide
        prose-p:my-2 prose-p:leading-relaxed prose-p:text-slate-700
        prose-strong:font-bold prose-strong:text-slate-900 prose-strong:bg-slate-100/70 prose-strong:px-1 prose-strong:py-0.5 prose-strong:rounded-sm
        prose-em:text-slate-700 prose-em:italic
        prose-ul:my-2.5 prose-ul:pl-5 prose-ul:list-disc prose-ul:space-y-1
        prose-ol:my-2.5 prose-ol:pl-5 prose-ol:list-decimal prose-ol:space-y-1
        prose-li:my-0.5 prose-li:leading-relaxed prose-li:text-slate-700
        prose-code:text-emerald-800 prose-code:bg-emerald-50 prose-code:border prose-code:border-emerald-200/60 prose-code:px-1.5 prose-code:py-0.5 prose-code:rounded-md prose-code:text-[12px] prose-code:font-mono prose-code:font-semibold prose-code:before:content-none prose-code:after:content-none
        prose-pre:bg-slate-900 prose-pre:text-slate-100 prose-pre:p-3.5 prose-pre:rounded-xl prose-pre:my-3 prose-pre:overflow-x-auto prose-pre:shadow-xs prose-pre:border prose-pre:border-slate-800
        prose-blockquote:border-l-4 prose-blockquote:border-emerald-600 prose-blockquote:bg-emerald-50/40 prose-blockquote:py-1.5 prose-blockquote:px-3 prose-blockquote:rounded-r-lg prose-blockquote:italic prose-blockquote:text-slate-700 prose-blockquote:my-2.5
        prose-hr:my-3.5 prose-hr:border-slate-200
        ${className}`}
    >
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        components={{
          // Tabelas GFM completas com scroll horizontal, zebra striping, cabeçalho destacado e bordas elegantes
          table: ({ children }) => (
            <div className="my-3 max-w-full overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-2xs">
              <table className="max-w-full text-xs text-left border-collapse not-prose">
                {children}
              </table>
            </div>
          ),
          thead: ({ children }) => (
            <thead className="bg-slate-100/90 text-slate-800 font-bold border-b border-slate-200 uppercase tracking-wider text-[11px]">
              {children}
            </thead>
          ),
          tbody: ({ children }) => (
            <tbody className="divide-y divide-slate-100 text-slate-700">{children}</tbody>
          ),
          tr: ({ children }) => (
            <tr className="hover:bg-emerald-50/40 transition-colors odd:bg-white even:bg-slate-50/60">
              {children}
            </tr>
          ),
          th: ({ children }) => (
            <th className="px-3.5 py-2.5 font-semibold text-slate-900 text-left border-r last:border-r-0 border-slate-200/80">
              {children}
            </th>
          ),
          td: ({ children }) => (
            <td className="px-3.5 py-2 text-slate-700 border-r last:border-r-0 border-slate-100 align-top leading-relaxed">
              {children}
            </td>
          ),
          // Links destacados que abrem em nova aba com segurança
          a: ({ href, children }) => (
            <a
              href={href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-emerald-700 hover:text-emerald-800 font-semibold underline underline-offset-4 decoration-emerald-300 hover:decoration-emerald-600 transition-colors"
            >
              <span>{children}</span>
              <ExternalLink className="w-3 h-3 inline-block shrink-0 opacity-80" />
            </a>
          ),
          // Parágrafos com espaçamento equilibrado
          p: ({ children }) => (
            <p className="my-2 leading-relaxed text-slate-700 break-words [overflow-wrap:anywhere]">
              {children}
            </p>
          ),
          // Listas ordenadas e não ordenadas com marcadores bem espaçados
          ul: ({ children }) => (
            <ul className="my-2 pl-5 list-disc space-y-1 text-slate-700 marker:text-emerald-600 break-words [overflow-wrap:anywhere]">
              {children}
            </ul>
          ),
          ol: ({ children }) => (
            <ol className="my-2 pl-5 list-decimal space-y-1 text-slate-700 marker:font-semibold marker:text-emerald-700 break-words [overflow-wrap:anywhere]">
              {children}
            </ol>
          ),
          li: ({ children }) => (
            <li className="my-0.5 leading-relaxed text-slate-700 pl-0.5 break-words [overflow-wrap:anywhere]">
              {children}
            </li>
          ),
          // Citação em bloco com destaque
          blockquote: ({ children }) => (
            <blockquote className="my-2.5 border-l-4 border-emerald-600 bg-emerald-50/50 py-1.5 px-3.5 rounded-r-lg italic text-slate-700">
              {children}
            </blockquote>
          ),
          // Código em linha e blocos de código com fundo distinto
          code: ({ className: codeClassName, children, ...props }) => {
            const isCodeBlock = /language-/.test(codeClassName || '')
            if (isCodeBlock) {
              return (
                <code
                  className={`block text-xs font-mono text-emerald-300 ${codeClassName || ''}`}
                  {...props}
                >
                  {children}
                </code>
              )
            }
            return (
              <code
                className="text-emerald-800 bg-emerald-50/90 border border-emerald-200/70 px-1.5 py-0.5 rounded-md text-[12px] font-mono font-medium not-prose inline-block break-words [overflow-wrap:anywhere] whitespace-normal"
                {...props}
              >
                {children}
              </code>
            )
          },
          pre: ({ children }) => (
            <div className="my-3 max-w-full overflow-x-auto rounded-xl bg-slate-900 border border-slate-800 p-3.5 text-slate-100 shadow-xs">
              <pre className="text-xs font-mono leading-relaxed m-0 p-0 overflow-x-auto">
                {children}
              </pre>
            </div>
          ),
          // Separador horizontal limpo
          hr: () => <hr className="my-3.5 border-t border-slate-200" />,
        }}
      >
        {safeContent}
      </ReactMarkdown>
    </div>
  )
}

export default MarkdownRenderer
