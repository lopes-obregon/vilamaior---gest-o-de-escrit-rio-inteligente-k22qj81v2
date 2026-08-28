/// <reference path="../pb_data/types.d.ts" />
migrate(
  (app) => {
    const col = app.findCollectionByNameOrId('contract_templates')
    const extractedContentField = col.fields.getByName('extracted_content')
    if (extractedContentField) {
      extractedContentField.max = 50000
    }
    app.save(col)
  },
  (app) => {
    const col = app.findCollectionByNameOrId('contract_templates')
    const extractedContentField = col.fields.getByName('extracted_content')
    if (extractedContentField) {
      extractedContentField.max = 5000
    }
    app.save(col)
  },
)
