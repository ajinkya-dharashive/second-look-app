import { ComponentProps } from 'react';
import { dateToIso, formatDate, maskDate, textToDate } from '../reminders/expiry';
import { DatePickerButton } from './DatePickerButton';
import { Field } from './Field';

type Props = Omit<ComponentProps<typeof Field>, 'value' | 'onChangeText' | 'right' | 'keyboardType' | 'maxLength' | 'mono' | 'placeholder'> & {
  /** The date as typed, DD/MM/YYYY (or partly typed). */
  value: string;
  onChangeText: (text: string) => void;
  /** Earliest and latest dates the calendar allows. Typing is not limited. */
  min?: Date;
  max?: Date;
};

/** A date input: type DD/MM/YYYY, or tap the calendar to pick one. */
export function DateField({ value, onChangeText, min, max, label, ...rest }: Props) {
  return (
    <Field
      {...rest}
      label={label}
      value={value}
      onChangeText={(t) => onChangeText(maskDate(t))}
      placeholder="DD/MM/YYYY"
      keyboardType="number-pad"
      maxLength={10}
      mono
      right={
        <DatePickerButton
          value={textToDate(value) ?? new Date()}
          min={min}
          max={max}
          label={`Choose ${label.toLowerCase()} from a calendar`}
          onPick={(d) => onChangeText(formatDate(dateToIso(d)))}
        />
      }
    />
  );
}
