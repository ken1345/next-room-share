export function getGenderRestrictionLabel(restriction: string | null | undefined) {
    switch (restriction) {
        case 'female': return '女性限定';
        case 'male': return '男性限定';
        case 'any': return '性別不問';
        default: return null;
    }
}
