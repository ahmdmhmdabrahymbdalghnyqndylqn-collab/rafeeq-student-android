import {useLocalSearchParams} from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {useAuth} from '../../lib/auth';
import {Text, TextInput} from '../../components/Typography';
import {useAppearance,nightStyles} from '../../lib/appearance';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {ActivityIndicator, Image, Linking, Modal, Pressable, ScrollView, StyleSheet, View} from 'react-native';
import { GlassPanel, AppSurface, palette } from '../../components/AppSurface';
import { type LibraryBook, fetchLibraryCatalog, formatMegabytes } from '../../lib/library';
import { artwork,TitleBar,Pill,JewelButton } from '../../components/Premium';
import { useLocale } from '../../lib/locale';

export default function LibraryScreen() {
  const {dark}=useAppearance();
  const styles=dark?nightStyles(baseAppearanceStyles):baseAppearanceStyles;
  const { direction, locale, t } = useLocale();
  const [books, setBooks] = useState<LibraryBook[]>([]);
  const [query, setQuery] = useState('');
  const [subject, setSubject] = useState('');
  const [selected, setSelected] = useState<LibraryBook | null>(null);
  const [state, setState] = useState<'loading' | 'ready' | 'error'>('loading');

  const load = useCallback(async () => {
    setState('loading');
    try {
      setBooks(await fetchLibraryCatalog());
      setState('ready');
    } catch {
      setState('error');
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void load();
    }, 0);
    return () => clearTimeout(timer);
  }, [load]);

  const subjects = useMemo(() => [...new Set(books.map((book) => book.subject))].sort((first, second) => first.localeCompare(second, 'ar')), [books]);
  const filtered = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase(locale === 'ar' ? 'ar' : 'en');
    return books.filter((book) => (!subject || book.subject === subject) && (!normalized || `${book.title} ${book.subject}`.toLocaleLowerCase(locale === 'ar' ? 'ar' : 'en').includes(normalized)));
  }, [books, locale, query, subject]);
  const {tool,book,nonce}=useLocalSearchParams<{tool?:string;book?:string;nonce?:string}>();
  const key='last.book.'+useAuth().session?.user.id;
  useEffect(()=>{
    if(selected)void AsyncStorage.setItem(key,String(selected.id)).catch(()=>undefined)
  },[key,selected]);
  useEffect(()=>{
    if(state!=='ready')return;
    let active=true;
    if(book){
      const term=book.trim().toLowerCase();
      const timer=setTimeout(()=>{setSubject('');setQuery(term);
      const found=books.filter(b=>(b.title+' '+b.subject).toLowerCase().includes(term));
      setSelected(found.length===1?found[0]:null);},0);return ()=>clearTimeout(timer)
    }else if(tool==='last')void AsyncStorage.getItem(key).then(id=>{
      if(active)setSelected(books.find(b=>String(b.id)===id)??null)
    }).catch(()=>undefined);
    return ()=>{active=false}
  },[state,book,books,tool,nonce,key]);
  const textAlign = direction === 'rtl' ? 'right' : 'left';

  const open = useCallback(async (url: string) => {
    const supported = await Linking.canOpenURL(url);
    if (supported) await Linking.openURL(url);
  }, []);

  return <AppSurface tabbed><ScrollView contentContainerStyle={styles.page} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
    <TitleBar title={t('library')} icon={artwork.library}/>
    <GlassPanel style={styles.searchBox}><Text style={{fontSize:20,color:dark?'#F2DFC9':palette.navy}}>⌕</Text><TextInput value={query} onChangeText={setQuery} placeholder={locale==='ar'?'ابحث عن كتاب أو ملخص ...':'Search for a book ...'} placeholderTextColor={dark?'#F0DBC3':palette.muted} style={[styles.searchField,{textAlign,color:dark?'#FBF5EE':palette.ink}]} accessibilityLabel={locale==='ar'?'البحث في المكتبة':'Search library'}/></GlassPanel>
    {state==='loading'&&<ActivityIndicator size="large" color={palette.blue}/>}
    {state==='error'&&<GlassPanel style={styles.sheet}><Text style={styles.error}>{locale==='ar'?'تعذر تحميل الكتب. تأكد من اتصال الإنترنت ثم أعد المحاولة.':'Could not load books. Check connection and retry.'}</Text><JewelButton label={locale==='ar'?'إعادة المحاولة':'Try again'} onPress={()=>void load()}/></GlassPanel>}
    {state==='ready'&&<><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}><Pill label={locale==='ar'?'الكل':'All'} active={!subject} onPress={()=>setSubject('')}/>{subjects.map(name=><Pill key={name} label={name} active={subject===name} onPress={()=>setSubject(name)}/>)}</ScrollView>
    {!filtered.length?<Text style={styles.empty}>{locale==='ar'?'لا توجد كتب مطابقة لبحثك.':'No matching books.'}</Text>:<View style={styles.coverGrid}>{filtered.map(book=><Pressable key={book.id} accessibilityRole="button" accessibilityLabel={book.title} onPress={()=>setSelected(book)} style={styles.book}><View style={styles.coverFrame}><Image source={{uri:book.coverUrl}} style={styles.originalCover} resizeMode="contain"/></View><Text numberOfLines={2} style={styles.coverLabel}>{book.title}</Text></Pressable>)}</View>}</>}
  </ScrollView><Modal transparent visible={!!selected} onRequestClose={()=>setSelected(null)} animationType="slide"><View style={styles.overlay}><GlassPanel style={styles.sheet}>{selected&&<><Pressable accessibilityRole="button" onPress={()=>setSelected(null)} style={{alignSelf:'flex-end'}}><Text style={{color:palette.blue,fontWeight:'900'}}>OK</Text></Pressable><Image source={{uri:selected.coverUrl}} style={styles.sheetCover} resizeMode="contain"/><Text style={[styles.sheetTitle,{textAlign}]}>{selected.title}</Text><Text style={[styles.sheetInfo,{textAlign}]}>{selected.pages} {locale==='ar'?'صفحة':'pages'} · {formatMegabytes(selected.size)}</Text><JewelButton label={locale==='ar'?'قراءة الكتاب':'Read book'} onPress={()=>void open(selected.readUrl)}/><JewelButton label={locale==='ar'?'تنزيل':'Download'} onPress={()=>void open(selected.downloadUrl)}/></>}</GlassPanel></View></Modal></AppSurface>;
}
const baseAppearanceStyles = StyleSheet.create({page:{padding:12,gap:12,paddingBottom:26},searchBox:{minHeight:40,borderRadius:24,flexDirection:'row',alignItems:'center',paddingHorizontal:14,gap:7},searchField:{flex:1,minHeight:40,fontSize:14,color:palette.ink},filters:{gap:8,paddingBottom:6},coverGrid:{flexDirection:'row',flexWrap:'wrap',justifyContent:'space-between',rowGap:16},book:{width:'31.5%',alignItems:'center',gap:6},coverFrame:{width:'100%',aspectRatio:.7,borderRadius:8,backgroundColor:'#FBF5EE',borderColor:'#7C6346',borderWidth:1.5,elevation:5,overflow:'hidden'},originalCover:{width:'100%',height:'100%'},coverLabel:{fontSize:12,lineHeight:17,color:palette.ink,fontWeight:'700',textAlign:'center'},empty:{textAlign:'center',color:palette.ink,padding:18},error:{color:'#8C3232',fontSize:14},overlay:{flex:1,backgroundColor:'#00000088',justifyContent:'flex-end',padding:12},sheet:{padding:16,gap:12,borderRadius:24},sheetCover:{width:'100%',height:230},sheetTitle:{color:palette.ink,fontSize:18,fontWeight:'900'},sheetInfo:{color:palette.muted,fontSize:13}});

