export const THIS_LIST = 'Count of this List';
export const SOURCE_COUNTS = 'Count of a source';

export function countGroups({ lists = [], listItems = null, prefix = '' } = {}) {
  return [
    ...(listItems === null || listItems === undefined
      ? []
      : [
          {
            group: THIS_LIST,
            options: [
              {
                value: `${prefix}items`,
                label: '{items}',
                hint:
                  typeof listItems === 'number'
                    ? `${listItems} ${listItems === 1 ? 'item' : 'items'} it shows`
                    : 'the items it shows',
              },
            ],
          },
        ]),
    ...(lists.length
      ? [
          {
            group: SOURCE_COUNTS,
            options: lists.map((id) => ({
              value: `${prefix}${id}.@count`,
              label: `{${id}.@count}`,
              hint: `items in ${id}`,
            })),
          },
        ]
      : []),
  ];
}
