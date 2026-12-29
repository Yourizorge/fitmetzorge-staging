import importlib.util,sys
sp=importlib.util.spec_from_file_location('b',__file__.replace("_test.py",".py"));b=importlib.util.module_from_spec(sp);sp.loader.exec_module(b)
assert b.gtin('8710400145981')=='08710400145981';assert b.gtin('8710400145980') is None;assert b.gtin('00041560')=='00000000041560';assert b.gtin('2112345678900') is None
assert round(b.energie(730,None,23,0,10))==174;assert b.energie(46,192,3.5,4.7,1.5)==46;assert round(b.energie(None,192,3.5,4.7,1.5))==46;assert b.energie(85,356,.1,2.6,0,alc=10.5)==85
assert b.energie(85,None,.1,2.6,0)==85;assert b.energie(22,97,0,1,0)==22;assert b.energie(222,1420,.1,83,.2)==222;assert round(b.energie(351.1,1923.4,7.6,60,19))==460
print('ok')
