declare module 'html2pdf.js' {
  interface Html2PdfOptions {
    margin?: number | [number, number] | [number, number, number, number]
    filename?: string
    image?: { type?: string; quality?: number }
    enableLinks?: boolean
    html2canvas?: {
      scale?: number
      useCORS?: boolean
      logging?: boolean
      letterRendering?: boolean
      allowTaint?: boolean
      windowWidth?: number
    }
    jsPDF?: {
      unit?: string
      format?: string | [number, number]
      orientation?: 'portrait' | 'landscape'
      compress?: boolean
    }
    pagebreak?: {
      mode?: string | string[]
      before?: string | string[]
      after?: string | string[]
      avoid?: string | string[]
    }
  }

  interface Html2PdfWorker {
    set(opt: Html2PdfOptions): Html2PdfWorker
    from(src: HTMLElement | string): Html2PdfWorker
    save(): Promise<void>
    outputPdf(type?: string): Promise<any>
    toPdf(): Html2PdfWorker
    get(type: string): Promise<any>
    then<TResult1 = void, TResult2 = never>(
      onfulfilled?: ((value: void) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null,
    ): Promise<TResult1 | TResult2>
  }

  function html2pdf(): Html2PdfWorker
  function html2pdf(element: HTMLElement | string, options?: Html2PdfOptions): Html2PdfWorker

  export default html2pdf
}
