interface Props {
  readonly error: string | undefined;
}

export function FormError({ error }: Props) {
  return (
    <p className="font-medium text-blood" role="alert">
      {error}
    </p>
  );
}
