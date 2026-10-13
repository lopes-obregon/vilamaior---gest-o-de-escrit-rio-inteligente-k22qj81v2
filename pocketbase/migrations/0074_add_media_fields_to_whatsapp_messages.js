migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('whatsapp_messages')

    if (!col.fields.getByName('media_file')) {
      col.fields.add(
        new FileField({
          name: 'media_file',
          maxSelect: 1,
          maxSize: 31457280, // ~30MB
          mimeTypes: [
            // Documentos
            'application/pdf',
            'application/msword',
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'application/vnd.ms-excel',
            'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            'application/vnd.ms-powerpoint',
            'application/vnd.openxmlformats-officedocument.presentationml.presentation',
            'text/plain',
            'text/csv',
            'application/zip',
            'application/x-zip-compressed',
            // Imagens
            'image/jpeg',
            'image/png',
            'image/webp',
            // Vídeos
            'video/mp4',
            'video/3gpp',
            'video/quicktime',
            // Áudios
            'audio/ogg',
            'audio/opus',
            'audio/mpeg',
            'audio/mp3',
            'audio/amr',
            'audio/aac',
            'audio/wav',
            'audio/webm',
            'audio/x-m4a',
            'audio/mp4',
          ],
        }),
      )
    }

    if (!col.fields.getByName('media_type')) {
      col.fields.add(
        new SelectField({
          name: 'media_type',
          values: ['text', 'document', 'image', 'video', 'audio', 'voice'],
          maxSelect: 1,
        }),
      )
    }

    if (!col.fields.getByName('media_name')) {
      col.fields.add(
        new TextField({
          name: 'media_name',
        }),
      )
    }

    if (!col.fields.getByName('media_mimetype')) {
      col.fields.add(
        new TextField({
          name: 'media_mimetype',
        }),
      )
    }

    if (!col.fields.getByName('media_size')) {
      col.fields.add(
        new NumberField({
          name: 'media_size',
        }),
      )
    }

    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('whatsapp_messages')
    const fieldsToRemove = [
      'media_file',
      'media_type',
      'media_name',
      'media_mimetype',
      'media_size',
    ]
    for (let i = 0; i < fieldsToRemove.length; i++) {
      const f = col.fields.getByName(fieldsToRemove[i])
      if (f) col.fields.removeByName(fieldsToRemove[i])
    }
    app.save(col)
  },
)
