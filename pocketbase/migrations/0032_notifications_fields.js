migrate(
  (app) => {
    const notifsCol = app.findCollectionByNameOrId('notifications')

    if (!notifsCol.fields.getByName('title')) {
      notifsCol.fields.add(
        new TextField({
          name: 'title',
          required: false,
        }),
      )
    }

    if (!notifsCol.fields.getByName('body')) {
      notifsCol.fields.add(
        new TextField({
          name: 'body',
          required: false,
        }),
      )
    }

    if (!notifsCol.fields.getByName('entity_id')) {
      notifsCol.fields.add(
        new TextField({
          name: 'entity_id',
          required: false,
        }),
      )
    }

    notifsCol.addIndex('idx_notifs_user_read', false, 'user_id, read', '')
    notifsCol.addIndex('idx_notifs_entity_type', false, 'entity_id, type', '')
    app.save(notifsCol)
  },
  (app) => {
    try {
      const notifsCol = app.findCollectionByNameOrId('notifications')
      notifsCol.removeIndex('idx_notifs_user_read')
      notifsCol.removeIndex('idx_notifs_entity_type')
      app.save(notifsCol)
    } catch (_) {}
  },
)
