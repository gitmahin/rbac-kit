export type StoragePermissionsType = {
  can: Set<string>;
};
export type AccessDataType = Map<string, StoragePermissionsType>;

export type PermissionType = {
  resource: string;
  action: string;
  Effect: "Allow" | "Deny";
};
