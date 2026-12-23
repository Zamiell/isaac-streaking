interface Props {
  readonly error: string | undefined;
}

export function FormError({ error }: Props) {
  return (
    <p className="text-sm font-medium text-red-700" role="alert">
      {error}
    </p>
  );
}
