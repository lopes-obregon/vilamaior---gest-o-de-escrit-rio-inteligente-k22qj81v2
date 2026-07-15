onRecordAfterCreateSuccess((e) => {
  const text = (e.record.getString('title') + '\n\n' + e.record.getString('content')).trim()
  if (!text) return e.next()
  try {
    const res = $ai.embed({ input: text })
    const record = $app.findRecordById('knowledge_base', e.record.id)
    record.set('embedding', res.data[0].embedding)
    $app.save(record)
  } catch (err) {
    $app.logger().error('embed create failed', 'id', e.record.id, 'error', err.message)
  }
  return e.next()
}, 'knowledge_base')
