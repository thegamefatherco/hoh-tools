import {
  NativeSelect,
  NativeSelectOption,
} from "@hoh-tools/ui/components/native-select";

/** Picks the game server a tool shows. Players on a single one never see it. */
export const ServerSelect = ({
  disabled = false,
  onChange,
  server,
  servers,
}: {
  disabled?: boolean;
  onChange: (server: string) => void;
  server: string;
  servers: readonly string[];
}) =>
  servers.length > 1 && (
    <NativeSelect
      aria-label="Server"
      disabled={disabled}
      onChange={(event) => {
        onChange(event.target.value);
      }}
      size="sm"
      value={server}
    >
      {servers.map((name) => (
        <NativeSelectOption key={name} value={name}>
          {name}
        </NativeSelectOption>
      ))}
    </NativeSelect>
  );
